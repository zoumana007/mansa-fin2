import { randomUUID } from "node:crypto";

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  exactLedgerAggregateAtoms,
  exactLedgerAmountFromAtoms,
  wholeLedgerUnitsFromAtoms,
  EXACT_LEDGER_SCALE,
} from "../ledger/exact-ledger-precision.js";
import type {
  CreateSelfWalletDto,
  SearchWalletAnnotationsDto,
  UpdateWalletStatusDto,
} from "./dto/wallet.dto.js";
import { canTransitionWallet } from "./wallet-policy.js";

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async createSelf(input: CreateSelfWalletDto, userId: string) {
    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const user = await transaction.user.findUnique({
            where: { id: userId },
            select: { countryCode: true },
          });
          if (user === null) throw new NotFoundException("User not found");
          if (user.countryCode !== null && user.countryCode !== input.countryCode)
            throw new BadRequestException("Wallet country must match user country");
          const ledgerAccount = await transaction.ledgerAccount.create({
            data: {
              publicReference: `led_acc_${randomUUID().replaceAll("-", "")}`,
              ownerType: "USER",
              ownerId: userId,
              type: "LIABILITY",
              subtype: `WALLET_${input.type}`,
              currencyCode: input.currencyCode,
              countryCode: input.countryCode,
              environment: input.environment,
              normalBalance: "CREDIT",
            },
          });
          const wallet = await transaction.wallet.create({
            data: {
              publicReference: `wal_${randomUUID().replaceAll("-", "")}`,
              ownerType: "USER",
              ownerId: userId,
              ownerUserId: userId,
              type: input.type,
              currencyCode: input.currencyCode,
              countryCode: input.countryCode,
              environment: input.environment,
              ledgerAccountId: ledgerAccount.id,
            },
            include: { ledgerAccount: true },
          });
          await transaction.walletAudit.create({
            data: {
              walletId: wallet.id,
              actorUserId: userId,
              action: "wallet.create",
              newValue: {
                status: wallet.status,
                type: wallet.type,
                currencyCode: wallet.currencyCode,
              },
            },
          });
          return wallet;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) throw new ConflictException("This wallet already exists");
      throw error;
    }
  }

  listSelf(userId: string) {
    return this.prisma.wallet.findMany({
      where: { ownerUserId: userId },
      include: { ledgerAccount: true },
      orderBy: { createdAt: "asc" },
    });
  }

  listAll() {
    return this.prisma.wallet.findMany({
      include: { ledgerAccount: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getSelf(walletId: string, userId: string) {
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: walletId, ownerUserId: userId },
      include: { ledgerAccount: true },
    });
    if (wallet === null) throw new NotFoundException("Wallet not found");
    return wallet;
  }

  async getSelfBalance(walletId: string, userId: string) {
    const wallet = await this.getSelf(walletId, userId);
    const totals = await this.prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: wallet.ledgerAccountId, status: "POSTED" },
      _sum: { amount: true, fractionalAtoms: true },
    });
    const atoms = (direction: "CREDIT" | "DEBIT") =>
      exactLedgerAggregateAtoms(totals.find((row) => row.direction === direction)?._sum);
    const balanceAtoms = atoms("CREDIT") - atoms("DEBIT");
    return {
      walletId,
      currencyCode: wallet.currencyCode,
      accountingBalance: wholeLedgerUnitsFromAtoms(balanceAtoms).toString(),
      availableBalance: wholeLedgerUnitsFromAtoms(balanceAtoms).toString(),
      exactAccountingBalance: exactLedgerAmountFromAtoms(balanceAtoms),
      reservedBalance: "0",
    };
  }

  async getSelfHistory(walletId: string, userId: string) {
    const wallet = await this.getSelf(walletId, userId);
    const [balances, entries] = await this.prisma.$transaction(
      [
        this.prisma.ledgerEntry.groupBy({
          by: ["direction"],
          where: { accountId: wallet.ledgerAccountId, status: "POSTED" },
          _sum: { amount: true, fractionalAtoms: true },
        }),
        this.prisma.ledgerEntry.findMany({
          where: { accountId: wallet.ledgerAccountId, status: "POSTED" },
          include: {
            transaction: {
              select: {
                id: true,
                type: true,
                description: true,
                effectiveAt: true,
                postedAt: true,
                businessReference: true,
                transactionNotes: {
                  where: { ownerUserId: userId },
                  take: 1,
                  select: {
                    id: true,
                    transactionId: true,
                    body: true,
                    createdAt: true,
                    updatedAt: true,
                  },
                },
                transactionTags: {
                  where: { ownerUserId: userId },
                  orderBy: { createdAt: "desc" },
                  select: { id: true, transactionId: true, tag: true, createdAt: true },
                },
                payment: {
                  select: {
                    publicReference: true,
                    type: true,
                    status: true,
                    feeAmount: true,
                    receipt: { select: { id: true, publicReference: true } },
                    transfer: {
                      select: {
                        publicReference: true,
                        status: true,
                        receipt: { select: { id: true, publicReference: true } },
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: [{ createdAt: "desc" }, { sequence: "desc" }, { id: "desc" }],
          take: 100,
        }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    const total = (direction: "CREDIT" | "DEBIT") =>
      exactLedgerAggregateAtoms(balances.find((item) => item.direction === direction)?._sum);
    let balanceAfter = total("CREDIT") - total("DEBIT");
    return entries.map((entry) => {
      const entryAtoms = entry.amount * EXACT_LEDGER_SCALE + BigInt(entry.fractionalAtoms);
      const signedAmount = entry.direction === "CREDIT" ? entryAtoms : -entryAtoms;
      const balanceBefore = balanceAfter - signedAmount;
      const { payment, transactionNotes, transactionTags, ...transaction } = entry.transaction;
      const operation =
        payment === null
          ? null
          : payment.transfer === null
            ? {
                kind: "PAYMENT" as const,
                reference: payment.publicReference,
                status: payment.status,
                feeAmount: payment.feeAmount.toString(),
                receiptReference: payment.receipt?.publicReference ?? null,
                receiptId: payment.receipt?.id ?? null,
              }
            : {
                kind: "TRANSFER" as const,
                reference: payment.transfer.publicReference,
                status: payment.transfer.status,
                feeAmount: payment.feeAmount.toString(),
                receiptReference: payment.transfer.receipt?.publicReference ?? null,
                receiptId: payment.transfer.receipt?.id ?? null,
              };
      const result = {
        ...entry,
        transaction: {
          ...transaction,
          personalNote: transactionNotes[0] ?? null,
          personalTags: transactionTags,
        },
        operation,
        amount: entry.amount.toString(),
        exactAmount: exactLedgerAmountFromAtoms(entryAtoms),
        accountingBalanceBefore: wholeLedgerUnitsFromAtoms(balanceBefore).toString(),
        accountingBalanceAfter: wholeLedgerUnitsFromAtoms(balanceAfter).toString(),
        exactAccountingBalanceBefore: exactLedgerAmountFromAtoms(balanceBefore),
        exactAccountingBalanceAfter: exactLedgerAmountFromAtoms(balanceAfter),
      };
      balanceAfter = balanceBefore;
      return result;
    });
  }

  async searchSelfAnnotations(walletId: string, userId: string, input: SearchWalletAnnotationsDto) {
    const wallet = await this.getSelf(walletId, userId);
    const query = input.query.trim();
    const limit = input.limit ?? 25;
    const entries = await this.prisma.ledgerEntry.findMany({
      where: {
        accountId: wallet.ledgerAccountId,
        status: "POSTED",
        transaction: {
          OR: [
            {
              transactionNotes: {
                some: { ownerUserId: userId, body: { contains: query, mode: "insensitive" } },
              },
            },
            {
              transactionTags: {
                some: { ownerUserId: userId, tag: { contains: query, mode: "insensitive" } },
              },
            },
          ],
        },
      },
      select: {
        id: true,
        direction: true,
        amount: true,
        fractionalAtoms: true,
        currencyCode: true,
        label: true,
        reference: true,
        createdAt: true,
        transaction: {
          select: {
            id: true,
            type: true,
            description: true,
            effectiveAt: true,
            postedAt: true,
            businessReference: true,
            transactionNotes: {
              where: { ownerUserId: userId },
              take: 1,
              select: {
                id: true,
                transactionId: true,
                body: true,
                createdAt: true,
                updatedAt: true,
              },
            },
            transactionTags: {
              where: { ownerUserId: userId },
              orderBy: { createdAt: "desc" },
              select: { id: true, transactionId: true, tag: true, createdAt: true },
            },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(input.cursor === undefined ? {} : { cursor: { id: input.cursor }, skip: 1 }),
      take: limit + 1,
    });
    const hasMore = entries.length > limit;
    const page = hasMore ? entries.slice(0, limit) : entries;
    return {
      items: page.map((entry) => {
        const { transactionNotes, transactionTags, ...transaction } = entry.transaction;
        return {
          ...entry,
          amount: entry.amount.toString(),
          exactAmount: exactLedgerAmountFromAtoms(
            entry.amount * EXACT_LEDGER_SCALE + BigInt(entry.fractionalAtoms),
          ),
          transaction: {
            ...transaction,
            personalNote: transactionNotes[0] ?? null,
            personalTags: transactionTags,
          },
        };
      }),
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async updateStatus(walletId: string, input: UpdateWalletStatusDto, actorUserId: string) {
    return this.prisma.$transaction(
      async (transaction) => {
        const wallet = await transaction.wallet.findUnique({ where: { id: walletId } });
        if (wallet === null) throw new NotFoundException("Wallet not found");
        if (!canTransitionWallet(wallet.status, input.status))
          throw new BadRequestException("Wallet status transition is not allowed");
        if (input.status === "ACTIVE" && wallet.verificationLevel === "UNVERIFIED")
          throw new BadRequestException("An unverified wallet cannot be activated");
        const result = await transaction.wallet.updateMany({
          where: { id: walletId, version: input.expectedVersion },
          data: {
            status: input.status,
            statusReason: input.reason,
            version: { increment: 1 },
            frozenAt: input.status === "FROZEN" ? new Date() : null,
            closedAt: input.status === "CLOSED" ? new Date() : null,
            ...(input.limits === undefined
              ? {}
              : { limits: input.limits as Prisma.InputJsonValue }),
          },
        });
        if (result.count !== 1) throw new ConflictException("Wallet was modified concurrently");
        await transaction.walletAudit.create({
          data: {
            walletId,
            actorUserId,
            action: "wallet.status.update",
            reason: input.reason,
            previousValue: { status: wallet.status, version: wallet.version },
            newValue: { status: input.status, version: wallet.version + 1 },
          },
        });
        return transaction.wallet.findUniqueOrThrow({ where: { id: walletId } });
      },
      { isolationLevel: "Serializable" },
    );
  }

  listAudit() {
    return this.prisma.walletAudit.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }
}
