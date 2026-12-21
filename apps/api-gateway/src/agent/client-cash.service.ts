import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { NotificationService } from "../notification/notification.service.js";
import { SupportService } from "../support/support.service.js";
import { AgentService } from "./agent.service.js";
import { buildCashLifecycleNotification } from "./cash-notification.js";
import { serializeCashReceipt } from "./cash-receipt.js";
import type {
  ClientCashFeeQuoteDto,
  ClientCashDisputeDto,
  ClientCashWithdrawalAuthorizationDto,
} from "./dto/client-cash.dto.js";

@Injectable()
export class ClientCashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly agents: AgentService,
    private readonly support: SupportService,
    private readonly notifications: NotificationService,
  ) {}

  private async resolveOwnedWallet(userId: string, walletId: string) {
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: walletId, ownerType: "USER", ownerUserId: userId, status: "ACTIVE" },
      select: {
        id: true,
        countryCode: true,
        currencyCode: true,
        environment: true,
        status: true,
      },
    });
    if (wallet === null) throw new NotFoundException("Client wallet not found");
    return wallet;
  }

  async listVisibleAgents(userId: string, walletId: string) {
    const wallet = await this.resolveOwnedWallet(userId, walletId);
    const agents = await this.prisma.cashAgent.findMany({
      where: {
        status: "ACTIVE",
        countryCode: wallet.countryCode,
        environment: wallet.environment,
      },
      select: {
        publicReference: true,
        type: true,
        status: true,
        countryCode: true,
        activatedAt: true,
      },
      orderBy: [{ activatedAt: "desc" }],
      take: 100,
    });

    return {
      wallet: {
        id: wallet.id,
        countryCode: wallet.countryCode,
        currencyCode: wallet.currencyCode,
        environment: wallet.environment,
      },
      agents: agents.map((agent) => ({
        publicReference: agent.publicReference,
        type: agent.type,
        status: agent.status,
        countryCode: agent.countryCode,
        activatedAt: agent.activatedAt,
        displayName: null,
        address: null,
        city: null,
        coordinates: null,
      })),
      locationDataAvailable: false,
    };
  }

  async quoteFee(userId: string, input: ClientCashFeeQuoteDto) {
    const wallet = await this.resolveOwnedWallet(userId, input.walletId);
    const quote = await this.agents.quoteFee({
      operationType: input.operationType,
      amount: input.amount,
      countryCode: wallet.countryCode,
      currencyCode: wallet.currencyCode,
      environment: wallet.environment,
    });

    return {
      operationType: quote.operationType,
      currencyCode: quote.currencyCode,
      amount: quote.amount,
      feeAmount: quote.feeAmount,
      totalCustomerDebit: quote.totalCustomerDebit,
      ruleVersion: quote.ruleVersion,
      effectiveFrom: quote.effectiveFrom,
      effectiveTo: quote.effectiveTo,
    };
  }

  async authorizeWithdrawal(userId: string, input: ClientCashWithdrawalAuthorizationDto) {
    const wallet = await this.resolveOwnedWallet(userId, input.walletId);
    const authorization = await this.agents.authorizeCashWithdrawal(
      {
        customerWalletId: wallet.id,
        agentReference: input.agentReference,
        amount: input.amount,
        countryCode: wallet.countryCode,
        currencyCode: wallet.currencyCode,
        environment: wallet.environment,
      },
      userId,
    );
    return {
      authorizationId: authorization.authorizationId,
      authorizationToken: authorization.authorizationToken,
      status: "ACTIVE" as const,
      agentReference: input.agentReference,
      amount: authorization.amount,
      feeAmount: authorization.feeAmount,
      totalCustomerDebit: authorization.totalCustomerDebit,
      currencyCode: wallet.currencyCode,
      expiresAt: authorization.expiresAt,
    };
  }

  async cancelWithdrawalAuthorization(userId: string, authorizationId: string) {
    return this.prisma.$transaction(async (database) => {
      const authorization = await database.cashWithdrawalAuthorization.findFirst({
        where: { id: authorizationId, customerUserId: userId },
        select: {
          id: true,
          cashAgentId: true,
          status: true,
          expiresAt: true,
          amount: true,
          feeAmount: true,
          currencyCode: true,
          countryCode: true,
          environment: true,
        },
      });
      if (authorization === null) throw new NotFoundException("Withdrawal authorization not found");
      if (authorization.status !== "ACTIVE")
        throw new BadRequestException("Withdrawal authorization is no longer active");
      const now = new Date();
      if (authorization.expiresAt <= now)
        throw new BadRequestException("Withdrawal authorization has expired");

      const cancelled = await database.cashWithdrawalAuthorization.updateMany({
        where: {
          id: authorization.id,
          customerUserId: userId,
          status: "ACTIVE",
          expiresAt: { gt: now },
        },
        data: { status: "CANCELLED" },
      });
      if (cancelled.count !== 1)
        throw new BadRequestException("Withdrawal authorization is no longer active");

      await database.cashNetworkAudit.create({
        data: {
          cashAgentId: authorization.cashAgentId,
          actorUserId: userId,
          action: "client.cash_withdrawal_authorization.cancel",
          previousValue: { status: "ACTIVE" },
          newValue: { status: "CANCELLED" },
        },
      });
      await this.notifications.createWithClient(
        database,
        buildCashLifecycleNotification({
          event: "CANCELLED",
          referenceId: authorization.id,
          businessReference: authorization.id,
          recipientUserId: userId,
          amount: authorization.amount,
          feeAmount: authorization.feeAmount,
          currencyCode: authorization.currencyCode,
          countryCode: authorization.countryCode,
          environment: authorization.environment,
        }),
        userId,
      );
      return {
        authorizationId: authorization.id,
        status: "CANCELLED" as const,
        cancelledAt: now,
      };
    });
  }

  async listWithdrawalAuthorizations(userId: string) {
    await this.expireWithdrawalAuthorizations(userId, new Date());
    const authorizations = await this.prisma.cashWithdrawalAuthorization.findMany({
      where: { customerUserId: userId },
      select: this.withdrawalAuthorizationSelect(),
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return authorizations.map((authorization) =>
      this.serializeWithdrawalAuthorization(authorization),
    );
  }

  async getWithdrawalAuthorization(userId: string, authorizationId: string) {
    await this.expireWithdrawalAuthorizations(userId, new Date(), authorizationId);
    const authorization = await this.prisma.cashWithdrawalAuthorization.findFirst({
      where: { id: authorizationId, customerUserId: userId },
      select: this.withdrawalAuthorizationSelect(),
    });
    if (authorization === null) throw new NotFoundException("Withdrawal authorization not found");
    return this.serializeWithdrawalAuthorization(authorization);
  }

  async listTransactions(userId: string) {
    const [deposits, withdrawals] = await Promise.all([
      this.prisma.cashDeposit.findMany({
        where: { customerWallet: { ownerType: "USER", ownerUserId: userId } },
        select: {
          id: true,
          publicReference: true,
          status: true,
          amount: true,
          feeAmount: true,
          currencyCode: true,
          countryCode: true,
          completedAt: true,
          createdAt: true,
          cashAgent: { select: { publicReference: true } },
          receipt: { select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      this.prisma.cashWithdrawal.findMany({
        where: { customerWallet: { ownerType: "USER", ownerUserId: userId } },
        select: {
          id: true,
          publicReference: true,
          status: true,
          amount: true,
          feeAmount: true,
          currencyCode: true,
          countryCode: true,
          completedAt: true,
          createdAt: true,
          cashAgent: { select: { publicReference: true } },
          receipt: { select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    return [
      ...deposits.map((item) => this.serializeTransaction("DEPOSIT", item)),
      ...withdrawals.map((item) => this.serializeTransaction("WITHDRAWAL", item)),
    ]
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .slice(0, 100);
  }

  listReceipts(userId: string) {
    return this.prisma.cashReceipt
      .findMany({
        where: { customerUserId: userId },
        include: { cashAgent: true, customer: { include: { profile: true } } },
        orderBy: { issuedAt: "desc" },
        take: 100,
      })
      .then((receipts) => receipts.map((receipt) => serializeCashReceipt(receipt)));
  }

  async getReceipt(userId: string, receiptId: string) {
    const receipt = await this.prisma.cashReceipt.findFirst({
      where: { id: receiptId, customerUserId: userId },
      include: { cashAgent: true, customer: { include: { profile: true } } },
    });
    if (receipt === null) throw new NotFoundException("Cash receipt not found");
    return serializeCashReceipt(receipt);
  }

  async openDispute(userId: string, transactionId: string, input: ClientCashDisputeDto) {
    const [deposit, withdrawal] = await Promise.all([
      this.prisma.cashDeposit.findFirst({
        where: {
          id: transactionId,
          customerWallet: { ownerType: "USER", ownerUserId: userId },
        },
        select: {
          id: true,
          publicReference: true,
          amount: true,
          feeAmount: true,
          currencyCode: true,
          countryCode: true,
          environment: true,
        },
      }),
      this.prisma.cashWithdrawal.findFirst({
        where: {
          id: transactionId,
          customerWallet: { ownerType: "USER", ownerUserId: userId },
        },
        select: {
          id: true,
          publicReference: true,
          amount: true,
          feeAmount: true,
          currencyCode: true,
          countryCode: true,
          environment: true,
        },
      }),
    ]);
    const operation = deposit ?? withdrawal;
    if (operation === null) throw new NotFoundException("Cash transaction not found");
    const operationType = deposit === null ? "withdrawal" : "deposit";
    const ticket = await this.support.createSelfIdempotent(
      {
        productCode: "cash_network",
        categoryCode: `cash_${operationType}_dispute`,
        subject: `Contestation Cash ${operation.publicReference}`,
        description: input.reason,
        priority: "NORMAL",
        correlationId: operation.publicReference,
      },
      userId,
      `${operationType}:${operation.id}`,
    );
    await this.notifications.create(
      buildCashLifecycleNotification({
        event: "DISPUTED",
        referenceId: ticket.id,
        businessReference: operation.publicReference,
        recipientUserId: userId,
        amount: operation.amount,
        feeAmount: operation.feeAmount,
        currencyCode: operation.currencyCode,
        countryCode: operation.countryCode,
        environment: operation.environment,
      }),
      userId,
    );
    return ticket;
  }

  private serializeTransaction(
    operationType: "DEPOSIT" | "WITHDRAWAL",
    transaction: {
      id: string;
      publicReference: string;
      status: string;
      amount: bigint;
      feeAmount: bigint;
      currencyCode: string;
      countryCode: string;
      completedAt: Date | null;
      createdAt: Date;
      cashAgent: { publicReference: string };
      receipt: { id: string } | null;
    },
  ) {
    return {
      id: transaction.id,
      reference: transaction.publicReference,
      operationType,
      status: transaction.status,
      amount: transaction.amount.toString(),
      feeAmount: transaction.feeAmount.toString(),
      totalCustomerAmount:
        operationType === "WITHDRAWAL"
          ? (transaction.amount + transaction.feeAmount).toString()
          : (transaction.amount - transaction.feeAmount).toString(),
      currencyCode: transaction.currencyCode,
      countryCode: transaction.countryCode,
      agentReference: transaction.cashAgent.publicReference,
      receiptId: transaction.receipt?.id ?? null,
      completedAt: transaction.completedAt,
      createdAt: transaction.createdAt,
    };
  }

  private expireWithdrawalAuthorizations(userId: string, now: Date, authorizationId?: string) {
    return this.prisma.$transaction(async (database) => {
      const due = await database.cashWithdrawalAuthorization.findMany({
        where: {
          customerUserId: userId,
          status: "ACTIVE",
          expiresAt: { lte: now },
          ...(authorizationId === undefined ? {} : { id: authorizationId }),
        },
        select: {
          id: true,
          amount: true,
          feeAmount: true,
          currencyCode: true,
          countryCode: true,
          environment: true,
        },
        take: 100,
      });
      for (const authorization of due) {
        const expired = await database.cashWithdrawalAuthorization.updateMany({
          where: { id: authorization.id, customerUserId: userId, status: "ACTIVE" },
          data: { status: "EXPIRED" },
        });
        if (expired.count !== 1) continue;
        await this.notifications.createWithClient(
          database,
          buildCashLifecycleNotification({
            event: "EXPIRED",
            referenceId: authorization.id,
            businessReference: authorization.id,
            recipientUserId: userId,
            amount: authorization.amount,
            feeAmount: authorization.feeAmount,
            currencyCode: authorization.currencyCode,
            countryCode: authorization.countryCode,
            environment: authorization.environment,
          }),
          userId,
        );
      }
    });
  }

  private withdrawalAuthorizationSelect() {
    return {
      id: true,
      status: true,
      amount: true,
      feeAmount: true,
      currencyCode: true,
      expiresAt: true,
      consumedAt: true,
      createdAt: true,
      cashAgent: { select: { publicReference: true } },
      withdrawal: { select: { id: true, publicReference: true, status: true } },
    } as const;
  }

  private serializeWithdrawalAuthorization(authorization: {
    id: string;
    status: string;
    amount: bigint;
    feeAmount: bigint;
    currencyCode: string;
    expiresAt: Date;
    consumedAt: Date | null;
    createdAt: Date;
    cashAgent: { publicReference: string };
    withdrawal: { id: string; publicReference: string; status: string } | null;
  }) {
    return {
      authorizationId: authorization.id,
      status: authorization.status,
      agentReference: authorization.cashAgent.publicReference,
      amount: authorization.amount.toString(),
      feeAmount: authorization.feeAmount.toString(),
      totalCustomerDebit: (authorization.amount + authorization.feeAmount).toString(),
      currencyCode: authorization.currencyCode,
      expiresAt: authorization.expiresAt,
      consumedAt: authorization.consumedAt,
      createdAt: authorization.createdAt,
      withdrawal: authorization.withdrawal,
    };
  }
}
