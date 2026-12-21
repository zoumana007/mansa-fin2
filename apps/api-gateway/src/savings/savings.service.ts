import { createHash, randomUUID } from "node:crypto";

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";
import {
  isSerializationConflict,
  withSerializationRetry,
} from "../database/serialization-retry.js";
import {
  executeFinancialIdempotency,
  requireIdempotencyKey,
} from "../database/financial-idempotency.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  hasSufficientExactLedgerBalance,
  ledgerBalanceAtoms,
  ledgerBalanceSum,
  wholeLedgerBalance,
} from "../ledger/ledger-balance.js";
import { LedgerService } from "../ledger/ledger.service.js";
import { isPostedLedgerResult } from "../ledger/ledger-policy.js";
import { NotificationService } from "../notification/notification.service.js";
import { nextSavingsRuleOccurrence } from "./savings-rule-calendar.js";
import { confirmedSavingsMovementReplay, savingsMovementPosting } from "./savings-movement.js";
import {
  savingsRuleSelection,
  savingsWithdrawalSelection,
  serializeSavingsWithdrawal,
} from "./savings-projection.js";
import type {
  AddSavingsVaultParticipantDto,
  DecideSavingsVaultWithdrawalDto,
  CreateSavingsRuleDto,
  CreateSavingsVaultDto,
  SavingsVaultMovementDto,
  UpdateSavingsRuleStatusDto,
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

function savingsMinor(value: string) {
  if (!/^[1-9]\d{0,18}$/u.test(value)) throw new BadRequestException("Invalid savings amount");
  const amount = BigInt(value);
  if (amount > 9223372036854775807n) throw new BadRequestException("Invalid savings amount");
  return amount;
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
    return this.prisma.$transaction(
      async (database) => {
        const vaults = await database.clientSavingsVault.findMany({
          where: {
            OR: [
              { ownerUserId: userId },
              {
                visibility: "SHARED",
                participants: { some: { userId, status: "ACTIVE" } },
              },
            ],
          },
          include: {
            participants: { where: { userId, status: "ACTIVE" }, select: { role: true }, take: 1 },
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
            id: vault.id,
            walletId: vault.walletId,
            title: vault.title,
            category: vault.category,
            imageUrl: vault.imageUrl,
            targetAmount: vault.targetAmount?.toString() ?? null,
            targetDate: vault.targetDate,
            status: vault.status,
            visibility: vault.visibility,
            withdrawalPolicy: vault.withdrawalPolicy,
            accessRole: vault.ownerUserId === userId ? "OWNER" : vault.participants[0]?.role,
            wallet: {
              id: vault.wallet.id,
              currencyCode: vault.wallet.currencyCode,
              countryCode: vault.wallet.countryCode,
              environment: vault.wallet.environment,
            },
            balance: await this.balance(vault.wallet.ledgerAccountId, database),
          })),
        );
      },
      { isolationLevel: "RepeatableRead" },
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
    if (input.title.trim() === "" || input.category.trim() === "")
      throw new BadRequestException("Vault title and category are required");
    const targetAmount = input.targetAmount === undefined ? null : savingsMinor(input.targetAmount);
    const initialContribution =
      input.initialContribution === undefined ? null : savingsMinor(input.initialContribution);
    const source = await this.sourceWallet(userId, input.sourceWalletId);
    await this.guard(source.countryCode, true, false, source.environment);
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
              targetAmount,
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
          if (initialContribution !== null) {
            await this.move(
              database,
              userId,
              vault,
              fundingWallet,
              initialContribution,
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
      if (this.serializationConflict(error))
        throw new ConflictException(
          "Savings creation changed concurrently; retry the same request",
        );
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
    return this.manualMovement(userId, vault, input, false);
  }

  async withdraw(userId: string, vaultId: string, input: SavingsVaultMovementDto) {
    const vault = await this.vault(userId, vaultId);
    return this.manualMovement(userId, vault, input, true);
  }

  async movementIdempotent(
    userId: string,
    vaultId: string,
    input: SavingsVaultMovementDto,
    headerKey: unknown,
    withdraw: boolean,
  ) {
    const replayKey = requireIdempotencyKey(headerKey);
    if (replayKey !== input.idempotencyKey)
      throw new ConflictException("Header and body idempotency keys must match");
    // Resolve ownership before replay. Do not hold transaction connections while
    // requesting another root-client connection during concurrent submissions.
    const vault = withdraw
      ? await this.vault(userId, vaultId)
      : await this.vaultForContribution(userId, vaultId);
    const other = await this.sourceWallet(userId, input.walletId, true);
    const amount = savingsMinor(input.amount);
    if (
      other.currencyCode !== vault.wallet.currencyCode ||
      other.countryCode !== vault.wallet.countryCode ||
      other.environment !== vault.wallet.environment
    )
      throw new BadRequestException("Wallet context must match savings vault");
    const direction = withdraw ? "withdraw" : "fund";
    const key = `savings:${direction}:${vault.id}:${replayKey}`;
    if (key.length > 150) throw new BadRequestException("Savings movement replay key is too long");
    const type = withdraw ? "SAVINGS_VAULT_WITHDRAWAL" : "SAVINGS_VAULT_FUND";
    const description = withdraw ? "Retrait du coffre" : "Alimentation du coffre";
    let readinessError: Error | undefined;
    try {
      await this.guard(vault.wallet.countryCode, false, true, vault.wallet.environment);
    } catch (error) {
      readinessError =
        error instanceof Error ? error : new Error("Savings capability check failed");
    }
    try {
      const response = await withSerializationRetry(() =>
        executeFinancialIdempotency(
          this.prisma,
          {
            userId,
            route: `POST /v1/savings/:vaultId/${direction}`,
            key: replayKey,
            request: {
              vaultId,
              environment: vault.wallet.environment,
              walletId: input.walletId,
              amount: input.amount,
              idempotencyKey: input.idempotencyKey,
            },
          },
          async (database) => {
            // Also adopt previously posted movements without posting again.
            const existing = await database.ledgerTransaction.findUnique({
              where: {
                environment_createdByUserId_idempotencyKey: {
                  environment: vault.wallet.environment,
                  createdByUserId: userId,
                  idempotencyKey: key,
                },
              },
              include: {
                entries: { orderBy: { sequence: "asc" } },
                journal: { select: { code: true } },
              },
            });
            if (existing !== null)
              return {
                status: 201,
                body: confirmedSavingsMovementReplay(
                  existing,
                  savingsMovementPosting(
                    vault,
                    other,
                    amount,
                    key,
                    type,
                    description,
                    withdraw,
                    existing.effectiveAt,
                  ),
                  userId,
                ),
              };
            if (readinessError !== undefined) throw readinessError;
            return {
              status: 201,
              body: await this.manualMovementWithClient(
                database,
                userId,
                vault,
                other,
                amount,
                key,
                type,
                description,
                withdraw,
              ),
            };
          },
          "Serializable",
        ),
      );
      return response.body;
    } catch (error) {
      if (isSerializationConflict(error) || uniqueError(error))
        throw new ConflictException("Savings movement is being processed; retry the same request");
      throw error;
    }
  }

  private async manualMovement(
    userId: string,
    vault: VaultWithWallet,
    input: SavingsVaultMovementDto,
    withdraw: boolean,
  ) {
    const amount = savingsMinor(input.amount);
    const other = await this.sourceWallet(userId, input.walletId, true);
    if (
      other.currencyCode !== vault.wallet.currencyCode ||
      other.countryCode !== vault.wallet.countryCode ||
      other.environment !== vault.wallet.environment
    )
      throw new BadRequestException("Wallet context must match savings vault");
    const key = `savings:${withdraw ? "withdraw" : "fund"}:${vault.id}:${input.idempotencyKey}`;
    if (key.length > 150) throw new BadRequestException("Savings movement replay key is too long");
    const type = withdraw ? "SAVINGS_VAULT_WITHDRAWAL" : "SAVINGS_VAULT_FUND";
    const description = withdraw ? "Retrait du coffre" : "Alimentation du coffre";
    const existing = await this.prisma.ledgerTransaction.findUnique({
      where: {
        environment_createdByUserId_idempotencyKey: {
          environment: vault.wallet.environment,
          createdByUserId: userId,
          idempotencyKey: key,
        },
      },
      include: { entries: { orderBy: { sequence: "asc" } }, journal: { select: { code: true } } },
    });
    if (existing !== null)
      return confirmedSavingsMovementReplay(
        existing,
        savingsMovementPosting(
          vault,
          other,
          amount,
          key,
          type,
          description,
          withdraw,
          existing.effectiveAt,
        ),
        userId,
      );
    await this.guard(vault.wallet.countryCode, false, true, vault.wallet.environment);
    return this.atomic((database) =>
      this.manualMovementWithClient(
        database,
        userId,
        vault,
        other,
        amount,
        key,
        type,
        description,
        withdraw,
      ),
    );
  }

  async requestWithdrawal(userId: string, vaultId: string, input: SavingsVaultMovementDto) {
    const amount = savingsMinor(input.amount);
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
    const request = await this.atomic(async (database) => {
      await this.lockActiveVault(database, vaultId, "OWNER_APPROVAL", userId);
      const saved = await database.clientSavingsVaultWithdrawalRequest.upsert({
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
          amount,
          idempotencyKey: input.idempotencyKey,
          requestHash,
        },
      });
      if (saved.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another request");
      return saved;
    });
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
    if (typeof input.approved !== "boolean")
      throw new BadRequestException("Withdrawal approval must be boolean");
    const vault = await this.vault(userId, vaultId);
    if (
      input.reason !== undefined &&
      (typeof input.reason !== "string" || input.reason.length > 280)
    )
      throw new BadRequestException("Invalid withdrawal decision reason");
    if (input.approved)
      await this.guard(vault.wallet.countryCode, false, true, vault.wallet.environment);
    return this.atomic(async (database) => {
      const request = await database.clientSavingsVaultWithdrawalRequest.findFirst({
        where: { id: requestId, vaultId, vault: { ownerUserId: userId } },
      });
      if (request === null)
        throw new NotFoundException("Savings vault withdrawal request was not found");
      if (request.status !== "PENDING")
        throw new ConflictException("Withdrawal decision is final; refresh the queue");
      const priorPosting = await database.ledgerTransaction.findUnique({
        where: {
          environment_createdByUserId_idempotencyKey: {
            environment: vault.wallet.environment,
            createdByUserId: userId,
            idempotencyKey: `savings:withdrawal-request:${request.id}`,
          },
        },
        select: { id: true },
      });
      if (priorPosting !== null || request.ledgerTransactionId !== null)
        throw new ConflictException("Withdrawal requires Ledger reconciliation");
      const claimed = await database.clientSavingsVaultWithdrawalRequest.updateMany({
        where: { id: request.id, vaultId, status: "PENDING" },
        data: {
          status: input.approved ? "APPROVED" : "REJECTED",
          decisionReason: optionalText(input.reason),
          decidedAt: new Date(),
        },
      });
      if (claimed.count !== 1)
        throw new ConflictException("Withdrawal decision changed concurrently");
      if (input.approved) {
        const activeVault = await database.clientSavingsVault.updateMany({
          where: {
            id: vaultId,
            ownerUserId: userId,
            status: "ACTIVE",
            withdrawalPolicy: "OWNER_APPROVAL",
          },
          data: { status: "ACTIVE" },
        });
        if (activeVault.count !== 1)
          throw new ConflictException("Savings vault withdrawal is not active");
        const destination = await database.wallet.findFirst({
          where: {
            id: request.destinationWalletId,
            ownerUserId: request.requesterUserId,
            status: "ACTIVE",
            type: { in: ["MAIN", "SECONDARY"] },
          },
        });
        if (
          destination?.currencyCode !== vault.wallet.currencyCode ||
          destination.countryCode !== vault.wallet.countryCode ||
          destination.environment !== vault.wallet.environment
        )
          throw new ConflictException("Withdrawal destination is unavailable");
        const posted = await this.move(
          database,
          userId,
          vault,
          destination,
          request.amount,
          `savings:withdrawal-request:${request.id}`,
          "SAVINGS_VAULT_SHARED_WITHDRAWAL",
          "Retrait approuvé du coffre partagé",
          true,
        );
        if (!isPostedLedgerResult(posted))
          throw new ConflictException("Savings vault Ledger transaction is unavailable");
        await database.clientSavingsVaultWithdrawalRequest.update({
          where: { id: request.id },
          data: { status: "EXECUTED", executedAt: new Date(), ledgerTransactionId: posted.id },
        });
      }
      await database.accessAudit.create({
        data: {
          actorUserId: userId,
          action: input.approved ? "savings.withdrawal.execute" : "savings.withdrawal.reject",
          targetType: "ClientSavingsVaultWithdrawalRequest",
          targetId: request.id,
          newValue: { status: input.approved ? "EXECUTED" : "REJECTED" },
        },
      });
      const result = await database.clientSavingsVaultWithdrawalRequest.findUniqueOrThrow({
        where: { id: request.id },
        select: savingsWithdrawalSelection,
      });
      return serializeSavingsWithdrawal(result);
    });
  }

  async listWithdrawalRequests(userId: string, vaultId: string) {
    await this.vault(userId, vaultId);
    const rows = await this.prisma.clientSavingsVaultWithdrawalRequest.findMany({
      where: { vaultId, status: "PENDING", vault: { ownerUserId: userId } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 100,
      select: savingsWithdrawalSelection,
    });
    return rows.map(serializeSavingsWithdrawal);
  }

  async setRuleStatus(
    userId: string,
    vaultId: string,
    ruleId: string,
    input: UpdateSavingsRuleStatusDto,
  ) {
    if (
      !["ACTIVE", "PAUSED"].includes(input.status) ||
      (input.status === "PAUSED" && input.resumeAt !== undefined)
    )
      throw new BadRequestException("Invalid savings rule status request");
    const vault = await this.vault(userId, vaultId);
    if (input.status === "ACTIVE")
      await this.guard(vault.wallet.countryCode, true, true, vault.wallet.environment);
    return this.atomic(async (database) => {
      const rule = await database.clientSavingsRule.findFirst({
        where: { id: ruleId, vaultId, vault: { ownerUserId: userId } },
      });
      if (rule === null) throw new NotFoundException("Savings rule not found");
      if (rule.status === "COMPLETED")
        throw new ConflictException("A completed savings rule cannot restart");
      const nextDate =
        input.resumeAt === undefined ? rule.nextExecutionAt : new Date(input.resumeAt);
      if (
        input.status === "ACTIVE" &&
        (!Number.isFinite(nextDate.getTime()) || nextDate <= new Date())
      )
        throw new BadRequestException("Choose a future execution date to resume");
      if (
        input.status === "ACTIVE" &&
        ((rule.endsAt !== null && nextDate > rule.endsAt) ||
          (rule.maxOccurrences !== null && rule.completedOccurrences >= rule.maxOccurrences))
      )
        throw new ConflictException("Savings rule contractual execution limit reached");
      if (rule.status === input.status) {
        if (nextDate.getTime() !== rule.nextExecutionAt.getTime())
          throw new ConflictException("An active rule cannot be rescheduled by replay");
        return database.clientSavingsRule.findUniqueOrThrow({
          where: { id: rule.id },
          select: savingsRuleSelection,
        });
      }
      if (input.status === "ACTIVE") {
        if (vault.status !== "ACTIVE") throw new ConflictException("Savings vault is not active");
        const existing = await database.ledgerTransaction.findUnique({
          where: {
            environment_createdByUserId_idempotencyKey: {
              environment: vault.wallet.environment,
              createdByUserId: userId,
              idempotencyKey: `savings:rule:${rule.id}:${rule.nextExecutionAt.toISOString()}`,
            },
          },
          select: { id: true },
        });
        if (existing !== null)
          throw new ConflictException("Savings rule requires Ledger reconciliation");
        const priorRun = await database.clientSavingsRuleRun.findUnique({
          where: { ruleId_scheduledAt: { ruleId, scheduledAt: rule.nextExecutionAt } },
          select: { status: true, failureCode: true },
        });
        if (priorRun?.status === "COMPLETED" || priorRun?.failureCode === "RECONCILIATION_REQUIRED")
          throw new ConflictException("Savings rule requires calendar reconciliation");
      }
      const changed = await database.clientSavingsRule.updateMany({
        where: {
          id: rule.id,
          vaultId,
          status: rule.status,
          nextExecutionAt: rule.nextExecutionAt,
          completedOccurrences: rule.completedOccurrences,
        },
        data: {
          status: input.status,
          ...(input.status === "ACTIVE" ? { nextExecutionAt: nextDate } : {}),
        },
      });
      if (changed.count !== 1) throw new ConflictException("Savings rule changed concurrently");
      if (input.status === "ACTIVE") {
        const activeVault = await database.clientSavingsVault.updateMany({
          where: { id: vaultId, ownerUserId: userId, status: "ACTIVE" },
          data: { status: "ACTIVE" },
        });
        if (activeVault.count !== 1) throw new ConflictException("Savings vault is not active");
      }
      await database.accessAudit.create({
        data: {
          actorUserId: userId,
          action: "savings.rule.status",
          targetType: "ClientSavingsRule",
          targetId: rule.id,
          newValue: { status: input.status, nextExecutionAt: nextDate.toISOString() },
        },
      });
      return database.clientSavingsRule.findUniqueOrThrow({
        where: { id: rule.id },
        select: savingsRuleSelection,
      });
    });
  }

  async setStatus(userId: string, vaultId: string, status: VaultStatus) {
    if (!["ACTIVE", "PAUSED", "ARCHIVED"].includes(status))
      throw new BadRequestException("Invalid savings vault status");
    const vault = await this.vault(userId, vaultId);
    if (status === "ACTIVE")
      await this.guard(vault.wallet.countryCode, true, true, vault.wallet.environment);
    return this.atomic(async (database) => {
      const before = await database.clientSavingsVault.findFirst({
        where: { id: vaultId, ownerUserId: userId },
        select: { id: true, status: true },
      });
      if (before === null) throw new NotFoundException("Savings vault was not found");
      if (before.status === "ARCHIVED") {
        if (status === "ARCHIVED") return before;
        throw new ConflictException("An archived savings vault cannot be reopened");
      }
      const changed = await database.clientSavingsVault.updateMany({
        where: { id: vaultId, ownerUserId: userId, status: before.status },
        data: { status },
      });
      if (changed.count !== 1) {
        const current = await database.clientSavingsVault.findFirst({
          where: { id: vaultId, ownerUserId: userId },
          select: { id: true, status: true },
        });
        if (current?.status === "ARCHIVED" && status === "ARCHIVED") return current;
        throw new ConflictException("An archived savings vault cannot be reopened");
      }
      if (status === "ARCHIVED") {
        const totals = await database.ledgerEntry.groupBy({
          by: ["direction"],
          where: { accountId: vault.wallet.ledgerAccountId, status: "POSTED" },
          _sum: ledgerBalanceSum,
        });
        if (ledgerBalanceAtoms(totals) !== 0n)
          throw new ConflictException("Withdraw all funds before archiving this savings vault");
        const [activeRules, pendingRequests, pendingEntries, pendingTransactions, ambiguousRuns] =
          await Promise.all([
            database.clientSavingsRule.count({ where: { vaultId, status: "ACTIVE" } }),
            database.clientSavingsVaultWithdrawalRequest.count({
              where: { vaultId, status: { in: ["PENDING", "APPROVED"] } },
            }),
            database.ledgerEntry.count({
              where: { accountId: vault.wallet.ledgerAccountId, status: "PENDING" },
            }),
            database.ledgerTransaction.count({
              where: {
                status: { in: ["DRAFT", "PREPARED"] },
                OR: [
                  { businessReference: vaultId },
                  { entries: { some: { accountId: vault.wallet.ledgerAccountId } } },
                ],
              },
            }),
            database.clientSavingsRuleRun.count({
              where: {
                rule: { vaultId },
                OR: [{ status: "PROCESSING" }, { failureCode: "RECONCILIATION_REQUIRED" }],
              },
            }),
          ]);
        if (
          activeRules + pendingRequests + pendingEntries + pendingTransactions + ambiguousRuns !==
          0
        )
          throw new ConflictException("Savings vault has active rules or unresolved operations");
        const wallet = await database.wallet.updateMany({
          where: {
            id: vault.wallet.id,
            ownerUserId: userId,
            type: "SAVINGS",
            status: "ACTIVE",
            ledgerAccountId: vault.wallet.ledgerAccountId,
          },
          data: { status: "CLOSED", closedAt: new Date(), version: { increment: 1 } },
        });
        const account = await database.ledgerAccount.updateMany({
          where: {
            id: vault.wallet.ledgerAccountId,
            status: "ACTIVE",
            ownerType: "USER",
            ownerId: userId,
            normalBalance: "CREDIT",
            subtype: "WALLET_SAVINGS",
            currencyCode: vault.wallet.currencyCode,
            countryCode: vault.wallet.countryCode,
            environment: vault.wallet.environment,
          },
          data: { status: "CLOSED", closedAt: new Date(), version: { increment: 1 } },
        });
        if (wallet.count !== 1 || account.count !== 1)
          throw new ConflictException("Savings accounts require review before closure");
        await database.walletAudit.create({
          data: {
            walletId: vault.wallet.id,
            actorUserId: userId,
            action: "savings.vault.archive",
            reason: "Empty savings vault archived by its owner",
            previousValue: { status: "ACTIVE" },
            newValue: { status: "CLOSED" },
          },
        });
        await database.ledgerAudit.create({
          data: {
            actorUserId: userId,
            action: "savings.account.close",
            reason: "Empty savings vault archived by its owner",
            details: {
              accountId: vault.wallet.ledgerAccountId,
              savingsVaultId: vaultId,
              status: "CLOSED",
            },
          },
        });
      }
      await database.accessAudit.create({
        data: {
          actorUserId: userId,
          action: "savings.vault.status",
          targetType: "ClientSavingsVault",
          targetId: vaultId,
          previousValue: { status: before.status },
          newValue: { status },
        },
      });
      return database.clientSavingsVault.findUniqueOrThrow({
        where: { id: vaultId },
        select: { id: true, status: true },
      });
    });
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
    await this.guard(vault.wallet.countryCode, true, false, vault.wallet.environment);
    if (input.userId === userId) throw new BadRequestException("Vault owner is already a member");
    const participantUser = await this.prisma.user.findFirst({
      where: { id: input.userId, status: "ACTIVE" },
      select: { id: true },
    });
    if (participantUser === null)
      throw new NotFoundException("Savings vault participant was not found");
    const participant = await this.prisma.$transaction(async (database) => {
      await this.lockActiveVault(database, vaultId);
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
    // An authenticated replay reads the original rule; elapsed dates or a paused vault
    // must not turn an already committed creation into an unrecoverable response.
    const hash = ruleRequestHash(input);
    const existing = await this.prisma.clientSavingsRule.findUnique({
      where: { vaultId_idempotencyKey: { vaultId, idempotencyKey: input.idempotencyKey } },
    });
    if (existing !== null) {
      if (existing.requestHash !== hash)
        throw new ConflictException("Idempotency key was already used with another request");
      return existing;
    }
    const amount = savingsMinor(input.amount);
    await this.guard(vault.wallet.countryCode, true, false, vault.wallet.environment);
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
    return this.atomic(async (database) => {
      await this.lockActiveVault(database, vaultId);
      return database.clientSavingsRule.create({
        data: {
          vaultId,
          sourceWalletId: source.id,
          amount,
          frequency: input.frequency,
          intervalDays,
          nextExecutionAt: firstExecutionAt,
          endsAt,
          maxOccurrences: input.maxOccurrences === undefined ? null : Number(input.maxOccurrences),
          idempotencyKey: input.idempotencyKey,
          requestHash: hash,
        },
      });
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
        runs: { orderBy: { scheduledAt: "asc" }, take: 1, select: { scheduledAt: true } },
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
    const claimWhere = {
      id: rule.id,
      status: "ACTIVE" as const,
      nextExecutionAt: occurrenceAt,
      completedOccurrences: rule.completedOccurrences,
      amount: rule.amount,
      frequency: rule.frequency,
      intervalDays: rule.intervalDays,
      sourceWalletId: rule.sourceWalletId,
      endsAt: rule.endsAt,
      maxOccurrences: rule.maxOccurrences,
    };
    const postingKey = `savings:rule:${rule.id}:${occurrenceAt.toISOString()}`;
    const ledgerKey = {
      environment: rule.vault.wallet.environment,
      createdByUserId: rule.vault.ownerUserId,
      idempotencyKey: postingKey,
    };
    try {
      await this.guard(rule.vault.wallet.countryCode, false, true, rule.vault.wallet.environment);
      if (
        (rule.endsAt !== null && occurrenceAt > rule.endsAt) ||
        (rule.maxOccurrences !== null && rule.completedOccurrences >= rule.maxOccurrences)
      )
        throw new ConflictException("Savings rule contractual execution limit reached");
      const next = nextSavingsRuleOccurrence(
        rule,
        occurrenceAt,
        rule.runs[0]?.scheduledAt ?? occurrenceAt,
      );
      await this.prisma.$transaction(
        async (database) => {
          // A real UPDATE acquires the rule row lock, shared with pause/resume.
          const claimed = await database.clientSavingsRule.updateMany({
            where: claimWhere,
            data: { status: "ACTIVE" },
          });
          if (claimed.count !== 1) return;
          const vaultClaim = await database.clientSavingsVault.updateMany({
            where: { id: rule.vaultId, ownerUserId: rule.vault.ownerUserId, status: "ACTIVE" },
            data: { status: "ACTIVE" },
          });
          if (vaultClaim.count !== 1) throw new ConflictException("Savings vault is not active");
          const source = await database.wallet.findFirst({
            where: {
              id: rule.sourceWalletId,
              ownerUserId: rule.vault.ownerUserId,
              status: "ACTIVE",
              type: { in: ["MAIN", "SECONDARY"] },
            },
          });
          if (
            source?.currencyCode !== rule.vault.wallet.currencyCode ||
            source.countryCode !== rule.vault.wallet.countryCode ||
            source.environment !== rule.vault.wallet.environment
          )
            throw new ConflictException("Savings rule funding context changed");
          const existing = await database.ledgerTransaction.findUnique({
            where: { environment_createdByUserId_idempotencyKey: ledgerKey },
            select: { id: true },
          });
          if (existing !== null)
            throw new ConflictException("Savings rule requires Ledger reconciliation");
          const run = await database.clientSavingsRuleRun.upsert({
            where: { ruleId_scheduledAt: { ruleId, scheduledAt: occurrenceAt } },
            update: {},
            create: { ruleId, scheduledAt: occurrenceAt },
          });
          if (run.status === "COMPLETED")
            throw new ConflictException("Savings calendar requires reconciliation");
          const posted = await this.move(
            database,
            rule.vault.ownerUserId,
            rule.vault,
            source,
            rule.amount,
            postingKey,
            "SAVINGS_VAULT_RULE_FUND",
            "Alimentation automatique du coffre",
            false,
            occurrenceAt,
          );
          if (!isPostedLedgerResult(posted))
            throw new ConflictException("Savings rule Ledger transaction is unavailable");
          await database.clientSavingsRuleRun.update({
            where: { id: run.id },
            data: {
              status: "COMPLETED",
              ledgerTransactionId: posted.id,
              completedAt: new Date(),
              failureCode: null,
              failureMessage: null,
            },
          });
          await database.clientSavingsRule.update({
            where: { id: rule.id },
            data: {
              completedOccurrences: { increment: 1 },
              failureAttempts: 0,
              nextExecutionAt: next ?? occurrenceAt,
              status: next === null ? "COMPLETED" : "ACTIVE",
            },
          });
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      // A known rollback conflict can be reconsidered on the next scheduler tick.
      if (this.serializationConflict(error)) return;
      await this.prisma
        .$transaction(
          async (database) => {
            const claimed = await database.clientSavingsRule.updateMany({
              where: claimWhere,
              data: { status: "PAUSED", failureAttempts: { increment: 1 } },
            });
            if (claimed.count !== 1) return; // Never overwrite a pause or a completed occurrence.
            const existing = await database.ledgerTransaction.findUnique({
              where: { environment_createdByUserId_idempotencyKey: ledgerKey },
              select: { id: true },
            });
            const oldRun = await database.clientSavingsRuleRun.findUnique({
              where: { ruleId_scheduledAt: { ruleId, scheduledAt: occurrenceAt } },
              select: { status: true },
            });
            const reconciliation = existing !== null || oldRun?.status === "COMPLETED";
            if (oldRun?.status !== "COMPLETED") {
              const failure = {
                status: "FAILED" as const,
                failureCode: reconciliation ? "RECONCILIATION_REQUIRED" : "EXECUTION_REJECTED",
                failureMessage: "Savings execution not confirmed; review required",
              };
              await database.clientSavingsRuleRun.upsert({
                where: { ruleId_scheduledAt: { ruleId, scheduledAt: occurrenceAt } },
                update: failure,
                create: { ruleId, scheduledAt: occurrenceAt, ...failure },
              });
            }
            await database.accessAudit.create({
              data: {
                actorUserId: rule.vault.ownerUserId,
                action: reconciliation
                  ? "savings.rule.reconciliation_required"
                  : "savings.rule.execution_paused",
                targetType: "ClientSavingsRule",
                targetId: rule.id,
                newValue: { status: "PAUSED" },
              },
            });
          },
          { isolationLevel: "Serializable" },
        )
        .catch((failure: unknown) => {
          if (!this.serializationConflict(failure)) throw failure;
        });
    }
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
    effectiveAt?: Date,
  ) {
    if (amount <= 0n) throw new BadRequestException("Savings vault amount must be positive");
    const debitWallet = withdraw ? vault.wallet : otherWallet;
    const totals = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: debitWallet.ledgerAccountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    if (!hasSufficientExactLedgerBalance(totals, amount))
      throw new BadRequestException("Insufficient available balance");
    return this.ledger.postTransactionWithClient(
      database,
      savingsMovementPosting(
        vault,
        otherWallet,
        amount,
        idempotencyKey,
        type,
        description,
        withdraw,
        effectiveAt ?? new Date(),
      ),
      userId,
    );
  }

  private async balance(
    accountId: string,
    database: Pick<Prisma.TransactionClient, "ledgerEntry"> = this.prisma,
  ) {
    const totals = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    return wholeLedgerBalance(totals).toString();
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
      where: { vaultId, userId, status: "ACTIVE", vault: { visibility: "SHARED" } },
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
      where: {
        vaultId,
        userId,
        status: "ACTIVE",
        role: "CONTRIBUTOR",
        vault: { visibility: "SHARED" },
      },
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

  private async manualMovementWithClient(
    database: Prisma.TransactionClient,
    userId: string,
    vault: VaultWithWallet,
    other: SourceWallet,
    amount: bigint,
    key: string,
    type: string,
    description: string,
    withdraw: boolean,
  ) {
    await this.lockActiveVault(database, vault.id, withdraw ? "FREE" : undefined, userId);
    const current = await database.wallet.findFirst({
      where: {
        id: other.id,
        ownerUserId: userId,
        status: "ACTIVE",
        type: { in: ["MAIN", "SECONDARY"] },
      },
    });
    if (
      current?.ledgerAccountId !== other.ledgerAccountId ||
      current.currencyCode !== other.currencyCode ||
      current.countryCode !== other.countryCode ||
      current.environment !== other.environment
    )
      throw new ConflictException("Savings funding context changed");
    const posted = await this.move(
      database,
      userId,
      vault,
      other,
      amount,
      key,
      type,
      description,
      withdraw,
    );
    if (!isPostedLedgerResult(posted))
      throw new ConflictException("Savings movement is not confirmed");
    return { id: posted.id, status: "POSTED" as const };
  }

  private async sourceWallet(
    userId: string,
    walletId: string,
    allowInactive = false,
  ): Promise<SourceWallet> {
    const wallet = await this.prisma.wallet.findFirst({
      where: {
        id: walletId,
        ownerUserId: userId,
        ...(allowInactive ? {} : { status: "ACTIVE" as const }),
        type: { in: ["MAIN", "SECONDARY"] },
      },
    });
    if (wallet === null) throw new NotFoundException("Funding wallet was not found");
    return wallet;
  }

  private async guard(
    countryCode: string,
    creating: boolean,
    servicing: boolean,
    environment: string,
  ) {
    const decision = await this.capabilities.evaluate({
      capabilityKey: "savingsVaults",
      countryCode,
      environment,
      surface: "CLIENT",
    });
    if (
      !decision.allowed ||
      (creating && !decision.newOperationsEnabled) ||
      (servicing && !decision.servicingEnabled)
    )
      throw new ConflictException("Savings vaults are not available");
  }

  private serializationConflict(error: unknown): boolean {
    return isSerializationConflict(error);
  }

  private async lockActiveVault(
    database: Prisma.TransactionClient,
    vaultId: string,
    withdrawalPolicy?: "FREE" | "OWNER_APPROVAL",
    contributorUserId?: string,
  ) {
    const claimed = await database.clientSavingsVault.updateMany({
      where: {
        id: vaultId,
        status: "ACTIVE",
        ...(withdrawalPolicy === undefined ? {} : { withdrawalPolicy }),
        ...(contributorUserId === undefined
          ? {}
          : {
              OR: [
                { ownerUserId: contributorUserId },
                {
                  visibility: "SHARED",
                  participants: {
                    some: { userId: contributorUserId, status: "ACTIVE", role: "CONTRIBUTOR" },
                  },
                },
              ],
            }),
      },
      data: { status: "ACTIVE" },
    });
    if (claimed.count !== 1) throw new ConflictException("Savings vault is not active");
  }

  private async atomic<T>(task: (database: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(task, { isolationLevel: "Serializable" });
    } catch (error) {
      if (this.serializationConflict(error))
        throw new ConflictException("Savings state changed concurrently; refresh and retry");
      if (uniqueError(error))
        throw new ConflictException("Savings request key conflicts; retry the same request");
      throw error;
    }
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
