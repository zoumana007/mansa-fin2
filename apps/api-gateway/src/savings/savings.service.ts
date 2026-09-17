import { createHash, randomUUID } from "node:crypto";

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { hasSufficientBalance } from "../payment/payment-policy.js";
import { LedgerService } from "../ledger/ledger.service.js";
import { NotificationService } from "../notification/notification.service.js";
import type {
  AddSavingsVaultParticipantDto,
  DecideSavingsVaultWithdrawalDto,
  CreateSavingsRuleDto,
  CreateSavingsVaultDto,
  SavingsVaultMovementDto,
} from "./dto/savings.dto.js";

type VaultStatus = "ACTIVE" | "PAUSED" | "ARCHIVED";
interface VaultWithWallet {
  id: string;
  status: VaultStatus;
  withdrawalPolicy: "FREE" | "OWNER_APPROVAL";
  wallet: {
    id: string;
    ledgerAccountId: string;
    currencyCode: string;
    countryCode: string;
    environment: string;
  };
}
interface SourceWallet {
  id: string;
  ledgerAccountId: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
}

function optionalText(value: string | undefined): string | null {
  const normalized = value?.trim();
  return normalized === undefined || normalized === "" ? null : normalized;
}

function vaultRequestHash(input: CreateSavingsVaultDto) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.sourceWalletId,
        input.title,
        input.category,
        input.imageUrl,
        input.targetAmount,
        input.targetDate,
        input.initialContribution,
      ]),
    )
    .digest("hex");
}

function uniqueError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function ruleRequestHash(input: CreateSavingsRuleDto) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.sourceWalletId,
        input.amount,
        input.frequency,
        input.firstExecutionAt,
        input.intervalDays,
        input.endsAt,
        input.maxOccurrences,
      ]),
    )
    .digest("hex");
}

@Injectable()
export class SavingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilities: CapabilityDecisionService,
    private readonly ledger: LedgerService,
    private readonly notifications?: NotificationService,
  ) {}

  async list(userId: string) {
    const vaults = await this.prisma.clientSavingsVault.findMany({
      where: { ownerUserId: userId },
      include: {
        wallet: {
          select: {
            id: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
            ledgerAccountId: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return Promise.all(
      vaults.map(async (vault) => ({
        ...this.serializeVault(vault),
        balance: await this.balance(vault.wallet.ledgerAccountId),
      })),
    );
  }

  async create(userId: string, input: CreateSavingsVaultDto) {
    const hash = vaultRequestHash(input);
    const existing = await this.prisma.clientSavingsVault.findUnique({
      where: {
        ownerUserId_idempotencyKey: { ownerUserId: userId, idempotencyKey: input.idempotencyKey },
      },
      include: {
        wallet: {
          select: {
            id: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
            ledgerAccountId: true,
          },
        },
      },
    });
    if (existing !== null) return this.replay(existing, hash);
    const source = await this.sourceWallet(userId, input.sourceWalletId);
    await this.guard(source.countryCode, true, false);
    const targetDate = input.targetDate === undefined ? undefined : new Date(input.targetDate);
    if (
      targetDate !== undefined &&
      (Number.isNaN(targetDate.getTime()) || targetDate <= new Date())
    )
      throw new BadRequestException("Vault target date must be in the future");
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const fundingWallet = await database.wallet.findFirst({
            where: {
              id: source.id,
              ownerUserId: userId,
              status: "ACTIVE",
              type: { in: ["MAIN", "SECONDARY"] },
            },
          });
          if (fundingWallet === null)
            throw new ConflictException("Funding wallet is not available");
          const ledgerAccount = await database.ledgerAccount.create({
            data: {
              publicReference: `led_acc_${randomUUID().replaceAll("-", "")}`,
              ownerType: "USER",
              ownerId: userId,
              type: "LIABILITY",
              subtype: "WALLET_SAVINGS",
              currencyCode: fundingWallet.currencyCode,
              countryCode: fundingWallet.countryCode,
              environment: fundingWallet.environment,
              normalBalance: "CREDIT",
            },
          });
          const wallet = await database.wallet.create({
            data: {
              publicReference: `wal_${randomUUID().replaceAll("-", "")}`,
              ownerType: "USER",
              ownerId: userId,
              ownerUserId: userId,
              type: "SAVINGS",
              currencyCode: fundingWallet.currencyCode,
              countryCode: fundingWallet.countryCode,
              environment: fundingWallet.environment,
              status: "ACTIVE",
              verificationLevel: fundingWallet.verificationLevel,
              ledgerAccountId: ledgerAccount.id,
            },
          });
          const vault = await database.clientSavingsVault.create({
            data: {
              ownerUserId: userId,
              walletId: wallet.id,
              title: input.title.trim(),
              category: input.category.trim(),
              imageUrl: optionalText(input.imageUrl),
              targetAmount: input.targetAmount === undefined ? null : BigInt(input.targetAmount),
              targetDate: targetDate ?? null,
              idempotencyKey: input.idempotencyKey,
              requestHash: hash,
            },
            include: {
              wallet: {
                select: {
                  id: true,
                  currencyCode: true,
                  countryCode: true,
                  environment: true,
                  ledgerAccountId: true,
                },
              },
            },
          });
          await database.walletAudit.create({
            data: {
              walletId: wallet.id,
              actorUserId: userId,
              action: "savings.vault.create",
              newValue: { vaultId: vault.id },
            },
          });
          if (input.initialContribution !== undefined) {
            await this.move(
              database,
              userId,
              vault,
              fundingWallet,
              BigInt(input.initialContribution),
              `savings:create:${vault.id}:${input.idempotencyKey}`,
              "SAVINGS_VAULT_INITIAL_CONTRIBUTION",
              "Alimentation initiale du coffre",
            );
          }
          return { ...this.serializeVault(vault), balance: input.initialContribution ?? "0" };
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (!uniqueError(error)) throw error;
      const concurrent = await this.prisma.clientSavingsVault.findUnique({
        where: {
          ownerUserId_idempotencyKey: { ownerUserId: userId, idempotencyKey: input.idempotencyKey },
        },
        include: {
          wallet: {
            select: {
              id: true,
              currencyCode: true,
              countryCode: true,
              environment: true,
              ledgerAccountId: true,
            },
          },
        },
      });
      if (concurrent === null) throw error;
      return this.replay(concurrent, hash);
    }
  }

  async fund(userId: string, vaultId: string, input: SavingsVaultMovementDto) {
    const vault = await this.vaultForContribution(userId, vaultId);
    await this.guard(vault.wallet.countryCode, false, true);
    if (vault.status !== "ACTIVE") throw new ConflictException("Savings vault is not active");
    const source = await this.sourceWallet(userId, input.walletId);
    if (
      source.currencyCode !== vault.wallet.currencyCode ||
      source.countryCode !== vault.wallet.countryCode ||
      source.environment !== vault.wallet.environment
    )
      throw new BadRequestException("Funding wallet context must match savings vault");
    return this.prisma.$transaction(
      (database) =>
        this.move(
          database,
          userId,
          vault,
          source,
          BigInt(input.amount),
          `savings:fund:${vault.id}:${input.idempotencyKey}`,
          "SAVINGS_VAULT_FUND",
          "Alimentation du coffre",
        ),
      { isolationLevel: "Serializable" },
    );
  }

  async withdraw(userId: string, vaultId: string, input: SavingsVaultMovementDto) {
    const vault = await this.vault(userId, vaultId);
    await this.guard(vault.wallet.countryCode, false, true);
    if (vault.status !== "ACTIVE" || vault.withdrawalPolicy !== "FREE")
      throw new ConflictException("Savings vault withdrawal is not currently available");
    const destination = await this.sourceWallet(userId, input.walletId);
    if (
      destination.currencyCode !== vault.wallet.currencyCode ||
      destination.countryCode !== vault.wallet.countryCode ||
      destination.environment !== vault.wallet.environment
    )
      throw new BadRequestException("Destination wallet context must match savings vault");
    return this.prisma.$transaction(
      (database) =>
        this.move(
          database,
          userId,
          vault,
          destination,
          BigInt(input.amount),
          `savings:withdraw:${vault.id}:${input.idempotencyKey}`,
          "SAVINGS_VAULT_WITHDRAWAL",
          "Retrait du coffre",
          true,
        ),
      { isolationLevel: "Serializable" },
    );
  }

  async requestWithdrawal(userId: string, vaultId: string, input: SavingsVaultMovementDto) {
    const vault = await this.vaultForContribution(userId, vaultId);
    if (vault.withdrawalPolicy !== "OWNER_APPROVAL")
      throw new ConflictException("This savings vault does not require a withdrawal request");
    const destination = await this.sourceWallet(userId, input.walletId);
    if (
      destination.currencyCode !== vault.wallet.currencyCode ||
      destination.countryCode !== vault.wallet.countryCode ||
      destination.environment !== vault.wallet.environment
    )
      throw new BadRequestException("Destination wallet context must match savings vault");
    const requestHash = createHash("sha256")
      .update(JSON.stringify([input.walletId, input.amount]))
      .digest("hex");
    const request = await this.prisma.clientSavingsVaultWithdrawalRequest.upsert({
      where: {
        vaultId_requesterUserId_idempotencyKey: {
          vaultId,
          requesterUserId: userId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      update: {},
      create: {
        vaultId,
        requesterUserId: userId,
        destinationWalletId: destination.id,
        amount: BigInt(input.amount),
        idempotencyKey: input.idempotencyKey,
        requestHash,
      },
    });
    if (request.requestHash !== requestHash)
      throw new ConflictException("Idempotency key was already used with another request");
    await this.notifications?.create(
      {
        recipientUserId: (
          await this.prisma.clientSavingsVault.findUniqueOrThrow({
            where: { id: vaultId },
            select: { ownerUserId: true },
          })
        ).ownerUserId,
        type: "IN_APP",
        category: "TRANSACTION",
        priority: "HIGH",
        sensitivity: "SENSITIVE",
        title: "Retrait de coffre à approuver",
        body: "Un contributeur demande un retrait d’un coffre partagé.",
        locale: "fr",
        countryCode: vault.wallet.countryCode,
        environment: vault.wallet.environment,
        source: "savings-service",
        businessReference: request.id,
        idempotencyKey: `savings-vault-withdrawal-request:${request.id}`,
      },
      userId,
    );
    return request;
  }

  async decideWithdrawal(
    userId: string,
    vaultId: string,
    requestId: string,
    input: DecideSavingsVaultWithdrawalDto,
  ) {
    const vault = await this.vault(userId, vaultId);
    const request = await this.prisma.clientSavingsVaultWithdrawalRequest.findFirst({
      where: { id: requestId, vaultId, status: "PENDING" },
    });
    if (request === null)
      throw new NotFoundException("Savings vault withdrawal request was not found");
    if (!input.approved)
      return this.prisma.clientSavingsVaultWithdrawalRequest.update({
        where: { id: request.id },
        data: {
          status: "REJECTED",
          decisionReason: optionalText(input.reason),
          decidedAt: new Date(),
        },
      });
    const destination = await this.sourceWallet(
      request.requesterUserId,
      request.destinationWalletId,
    );
    const transaction = await this.prisma.$transaction(
      (database) =>
        this.move(
          database,
          userId,
          vault,
          destination,
          request.amount,
          `savings:withdrawal-request:${request.id}`,
          "SAVINGS_VAULT_SHARED_WITHDRAWAL",
          "Retrait approuvé du coffre partagé",
          true,
        ),
      { isolationLevel: "Serializable" },
    );
    if (transaction === null)
      throw new ConflictException("Savings vault Ledger transaction is unavailable");
    return this.prisma.clientSavingsVaultWithdrawalRequest.update({
      where: { id: request.id },
      data: {
        status: "EXECUTED",
        decisionReason: optionalText(input.reason),
        decidedAt: new Date(),
        executedAt: new Date(),
        ledgerTransactionId: transaction.id,
      },
    });
  }

  async setStatus(userId: string, vaultId: string, status: VaultStatus) {
    const vault = await this.vault(userId, vaultId);
    await this.guard(vault.wallet.countryCode, status === "ACTIVE", true);
    if (vault.status === "ARCHIVED" && status !== "ARCHIVED")
      throw new ConflictException("An archived savings vault cannot be reopened");
    return this.prisma.clientSavingsVault.update({ where: { id: vault.id }, data: { status } });
  }

  async listParticipants(userId: string, vaultId: string) {
    const vault = await this.vaultForMember(userId, vaultId);
    return this.prisma.clientSavingsVaultParticipant.findMany({
      where: { vaultId: vault.id, status: "ACTIVE" },
      select: { id: true, userId: true, role: true, status: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
  }

  async addParticipant(userId: string, vaultId: string, input: AddSavingsVaultParticipantDto) {
    const vault = await this.vault(userId, vaultId);
    await this.guard(vault.wallet.countryCode, true, false);
    if (input.userId === userId) throw new BadRequestException("Vault owner is already a member");
    const participantUser = await this.prisma.user.findFirst({
      where: { id: input.userId, status: "ACTIVE" },
      select: { id: true },
    });
    if (participantUser === null)
      throw new NotFoundException("Savings vault participant was not found");
    const participant = await this.prisma.$transaction(async (database) => {
      const updated = await database.clientSavingsVault.update({
        where: { id: vault.id },
        data: { visibility: "SHARED", withdrawalPolicy: "OWNER_APPROVAL" },
      });
      const membership = await database.clientSavingsVaultParticipant.upsert({
        where: { vaultId_userId: { vaultId: vault.id, userId: input.userId } },
        update: { role: input.role, status: "ACTIVE" },
        create: { vaultId: vault.id, userId: input.userId, role: input.role },
      });
      await database.accessAudit.create({
        data: {
          actorUserId: userId,
          action: "savings.vault.participant.add",
          targetType: "ClientSavingsVault",
          targetId: vault.id,
          newValue: {
            participantUserId: input.userId,
            role: input.role,
            visibility: updated.visibility,
          },
        },
      });
      return membership;
    });
    if (this.notifications !== undefined)
      await this.notifications.create(
        {
          recipientUserId: input.userId,
          type: "IN_APP",
          category: "TRANSACTION",
          priority: "NORMAL",
          sensitivity: "SENSITIVE",
          title: "Vous participez à un coffre partagé",
          body: `Vous avez été ajouté au coffre « ${vaultId} » comme ${input.role === "CONTRIBUTOR" ? "contributeur" : "lecteur"}.`,
          locale: "fr",
          countryCode: vault.wallet.countryCode,
          environment: vault.wallet.environment,
          source: "savings-service",
          businessReference: vault.id,
          idempotencyKey: `savings-vault-participant:${vault.id}:${input.userId}`,
        },
        userId,
      );
    return participant;
  }

  async listRules(userId: string, vaultId: string) {
    await this.vault(userId, vaultId);
    return this.prisma.clientSavingsRule.findMany({
      where: { vaultId },
      orderBy: { nextExecutionAt: "asc" },
    });
  }

  async createRule(userId: string, vaultId: string, input: CreateSavingsRuleDto) {
    const vault = await this.vault(userId, vaultId);
    await this.guard(vault.wallet.countryCode, true, false);
    if (vault.status !== "ACTIVE") throw new ConflictException("Savings vault is not active");
    const source = await this.sourceWallet(userId, input.sourceWalletId);
    if (
      source.currencyCode !== vault.wallet.currencyCode ||
      source.countryCode !== vault.wallet.countryCode ||
      source.environment !== vault.wallet.environment
    )
      throw new BadRequestException("Funding wallet context must match savings vault");
    const firstExecutionAt = new Date(input.firstExecutionAt);
    const endsAt = input.endsAt === undefined ? null : new Date(input.endsAt);
    const intervalDays = input.intervalDays === undefined ? null : Number(input.intervalDays);
    if (
      firstExecutionAt <= new Date() ||
      Number.isNaN(firstExecutionAt.getTime()) ||
      (endsAt !== null && (Number.isNaN(endsAt.getTime()) || endsAt <= firstExecutionAt)) ||
      (input.frequency === "CUSTOM_DAYS" && (intervalDays === null || intervalDays < 1)) ||
      (input.frequency !== "CUSTOM_DAYS" && intervalDays !== null)
    )
      throw new BadRequestException("Savings rule inputs are invalid");
    const hash = ruleRequestHash(input);
    const existing = await this.prisma.clientSavingsRule.findUnique({
      where: { vaultId_idempotencyKey: { vaultId, idempotencyKey: input.idempotencyKey } },
    });
    if (existing !== null) {
      if (existing.requestHash !== hash)
        throw new ConflictException("Idempotency key was already used with another request");
      return existing;
    }
    return this.prisma.clientSavingsRule.create({
      data: {
        vaultId,
        sourceWalletId: source.id,
        amount: BigInt(input.amount),
        frequency: input.frequency,
        intervalDays,
        nextExecutionAt: firstExecutionAt,
        endsAt,
        maxOccurrences: input.maxOccurrences === undefined ? null : Number(input.maxOccurrences),
        idempotencyKey: input.idempotencyKey,
        requestHash: hash,
      },
    });
  }

  async runDueRules() {
    const due = await this.prisma.clientSavingsRule.findMany({
      where: { status: "ACTIVE", nextExecutionAt: { lte: new Date() } },
      take: 50,
      orderBy: { nextExecutionAt: "asc" },
    });
    for (const rule of due) await this.runRule(rule.id);
  }

  private async runRule(ruleId: string) {
    const rule = await this.prisma.clientSavingsRule.findFirst({
      where: { id: ruleId, status: "ACTIVE", nextExecutionAt: { lte: new Date() } },
      include: {
        vault: {
          include: {
            wallet: {
              select: {
                id: true,
                ledgerAccountId: true,
                currencyCode: true,
                countryCode: true,
                environment: true,
              },
            },
          },
        },
        sourceWallet: {
          select: {
            id: true,
            ledgerAccountId: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
          },
        },
      },
    });
    if (rule === null) return;
    const occurrenceAt = rule.nextExecutionAt;
    const run = await this.prisma.clientSavingsRuleRun.upsert({
      where: { ruleId_scheduledAt: { ruleId, scheduledAt: occurrenceAt } },
      update: {},
      create: { ruleId, scheduledAt: occurrenceAt },
    });
    if (run.status === "COMPLETED") return;
    try {
      await this.guard(rule.vault.wallet.countryCode, false, true);
      if (rule.vault.status !== "ACTIVE")
        throw new ConflictException("Savings vault is not active");
      const transaction = await this.prisma.$transaction(
        (database) =>
          this.move(
            database,
            rule.vault.ownerUserId,
            rule.vault,
            rule.sourceWallet,
            rule.amount,
            `savings:rule:${rule.id}:${occurrenceAt.toISOString()}`,
            "SAVINGS_VAULT_RULE_FUND",
            "Alimentation automatique du coffre",
          ),
        { isolationLevel: "Serializable" },
      );
      if (transaction === null)
        throw new ConflictException("Savings rule Ledger transaction is unavailable");
      const next = this.nextRuleOccurrence(rule, occurrenceAt);
      await this.prisma.$transaction((database) =>
        Promise.all([
          database.clientSavingsRuleRun.update({
            where: { id: run.id },
            data: {
              status: "COMPLETED",
              ledgerTransactionId: transaction.id,
              completedAt: new Date(),
            },
          }),
          database.clientSavingsRule.update({
            where: { id: rule.id },
            data: {
              completedOccurrences: { increment: 1 },
              failureAttempts: 0,
              nextExecutionAt: next ?? occurrenceAt,
              status: next === null ? "COMPLETED" : "ACTIVE",
            },
          }),
        ]),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message.slice(0, 280) : "Savings rule execution failed";
      await this.prisma.$transaction((database) =>
        Promise.all([
          database.clientSavingsRuleRun.update({
            where: { id: run.id },
            data: { status: "FAILED", failureCode: "EXECUTION_REJECTED", failureMessage: message },
          }),
          database.clientSavingsRule.update({
            where: { id: rule.id },
            data: { status: "PAUSED", failureAttempts: { increment: 1 } },
          }),
        ]),
      );
    }
  }

  private nextRuleOccurrence(
    rule: {
      frequency: "WEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
      intervalDays: number | null;
      endsAt: Date | null;
      maxOccurrences: number | null;
      completedOccurrences: number;
    },
    occurrenceAt: Date,
  ) {
    if (rule.maxOccurrences !== null && rule.completedOccurrences + 1 >= rule.maxOccurrences)
      return null;
    const next = new Date(occurrenceAt);
    if (rule.frequency === "WEEKLY") next.setUTCDate(next.getUTCDate() + 7);
    else if (rule.frequency === "MONTHLY") next.setUTCMonth(next.getUTCMonth() + 1);
    else next.setUTCDate(next.getUTCDate() + (rule.intervalDays ?? 1));
    return rule.endsAt !== null && next > rule.endsAt ? null : next;
  }

  private async move(
    database: Prisma.TransactionClient,
    userId: string,
    vault: VaultWithWallet,
    otherWallet: SourceWallet,
    amount: bigint,
    idempotencyKey: string,
    type: string,
    description: string,
    withdraw = false,
  ) {
    if (amount <= 0n) throw new BadRequestException("Savings vault amount must be positive");
    const debitWallet = withdraw ? vault.wallet : otherWallet;
    const creditWallet = withdraw ? otherWallet : vault.wallet;
    const totals = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: debitWallet.ledgerAccountId, status: "POSTED" },
      _sum: { amount: true },
    });
    const total = (direction: "CREDIT" | "DEBIT") =>
      totals.find((item) => item.direction === direction)?._sum.amount ?? 0n;
    if (!hasSufficientBalance(total("CREDIT"), total("DEBIT"), amount))
      throw new BadRequestException("Insufficient available balance");
    return this.ledger.postTransactionWithClient(
      database,
      {
        journalCode: "GENERAL",
        type,
        businessReference: vault.id,
        idempotencyKey,
        currencyCode: vault.wallet.currencyCode,
        countryCode: vault.wallet.countryCode,
        environment: vault.wallet.environment,
        description,
        correlationId: vault.id,
        source: "savings-service",
        effectiveAt: new Date().toISOString(),
        metadata: { savingsVaultId: vault.id },
        entries: [
          {
            accountId: debitWallet.ledgerAccountId,
            direction: "DEBIT",
            amount: amount.toString(),
            label: description,
          },
          {
            accountId: creditWallet.ledgerAccountId,
            direction: "CREDIT",
            amount: amount.toString(),
            label: description,
          },
        ],
      },
      userId,
    );
  }

  private async balance(accountId: string) {
    const totals = await this.prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId, status: "POSTED" },
      _sum: { amount: true },
    });
    const total = (direction: "CREDIT" | "DEBIT") =>
      totals.find((item) => item.direction === direction)?._sum.amount ?? 0n;
    return (total("CREDIT") - total("DEBIT")).toString();
  }

  private async vault(userId: string, vaultId: string): Promise<VaultWithWallet> {
    const vault = await this.prisma.clientSavingsVault.findFirst({
      where: { id: vaultId, ownerUserId: userId },
      include: {
        wallet: {
          select: {
            id: true,
            ledgerAccountId: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
          },
        },
      },
    });
    if (vault === null) throw new NotFoundException("Savings vault was not found");
    return vault;
  }

  private async vaultForMember(userId: string, vaultId: string): Promise<VaultWithWallet> {
    const ownerVault = await this.prisma.clientSavingsVault.findFirst({
      where: { id: vaultId, ownerUserId: userId },
      include: {
        wallet: {
          select: {
            id: true,
            ledgerAccountId: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
          },
        },
      },
    });
    if (ownerVault !== null) return ownerVault;
    const membership = await this.prisma.clientSavingsVaultParticipant.findFirst({
      where: { vaultId, userId, status: "ACTIVE" },
      include: {
        vault: {
          include: {
            wallet: {
              select: {
                id: true,
                ledgerAccountId: true,
                currencyCode: true,
                countryCode: true,
                environment: true,
              },
            },
          },
        },
      },
    });
    if (membership === null) throw new NotFoundException("Savings vault was not found");
    return membership.vault;
  }

  private async vaultForContribution(userId: string, vaultId: string): Promise<VaultWithWallet> {
    const ownerVault = await this.prisma.clientSavingsVault.findFirst({
      where: { id: vaultId, ownerUserId: userId },
      include: {
        wallet: {
          select: {
            id: true,
            ledgerAccountId: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
          },
        },
      },
    });
    if (ownerVault !== null) return ownerVault;
    const membership = await this.prisma.clientSavingsVaultParticipant.findFirst({
      where: { vaultId, userId, status: "ACTIVE", role: "CONTRIBUTOR" },
      include: {
        vault: {
          include: {
            wallet: {
              select: {
                id: true,
                ledgerAccountId: true,
                currencyCode: true,
                countryCode: true,
                environment: true,
              },
            },
          },
        },
      },
    });
    if (membership === null)
      throw new NotFoundException("Savings vault contribution access was not found");
    return membership.vault;
  }

  private async sourceWallet(userId: string, walletId: string): Promise<SourceWallet> {
    const wallet = await this.prisma.wallet.findFirst({
      where: {
        id: walletId,
        ownerUserId: userId,
        status: "ACTIVE",
        type: { in: ["MAIN", "SECONDARY"] },
      },
    });
    if (wallet === null) throw new NotFoundException("Funding wallet was not found");
    return wallet;
  }

  private async guard(countryCode: string, creating: boolean, servicing: boolean) {
    const decision = await this.capabilities.evaluate({
      capabilityKey: "savingsVaults",
      countryCode,
      environment: "DEVELOPMENT",
      surface: "CLIENT",
    });
    if (
      !decision.allowed ||
      (creating && !decision.newOperationsEnabled) ||
      (servicing && !decision.servicingEnabled)
    )
      throw new ConflictException("Savings vaults are not available");
  }

  private replay<
    T extends {
      requestHash: string;
      targetAmount: bigint | null;
      wallet: { id: string; currencyCode: string; countryCode: string; environment: string };
    },
  >(vault: T, hash: string) {
    if (vault.requestHash !== hash)
      throw new ConflictException("Idempotency key was already used with another request");
    return this.serializeVault(vault);
  }

  private serializeVault<
    T extends {
      wallet: { id: string; currencyCode: string; countryCode: string; environment: string };
      targetAmount: bigint | null;
    },
  >(vault: T) {
    return { ...vault, targetAmount: vault.targetAmount?.toString() ?? null, wallet: vault.wallet };
  }
}
