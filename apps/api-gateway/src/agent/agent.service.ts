import { createHash, randomBytes, randomUUID } from "node:crypto";

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import {
  executeFinancialIdempotency,
  requireIdempotencyKey,
  type FinancialIdempotencyContext,
} from "../database/financial-idempotency.js";
import {
  isSerializationConflict,
  withSerializationRetry,
} from "../database/serialization-retry.js";
import {
  exactLedgerBalance,
  hasSufficientExactLedgerBalance,
  ledgerBalanceSum,
  wholeLedgerBalance,
} from "../ledger/ledger-balance.js";
import { LedgerService } from "../ledger/ledger.service.js";
import { isPostedLedgerResult } from "../ledger/ledger-policy.js";
import type { Prisma } from "../generated/prisma/client.js";
import { NotificationService } from "../notification/notification.service.js";
import type {
  CloseCashRegisterDto,
  AuthorizeCashWithdrawalDto,
  CreateCashDepositDto,
  CreateCashAgentDto,
  CreateCashFeeRuleDto,
  CreateCashLimitRuleDto,
  DeclareCashRegisterDto,
  ExecuteCashWithdrawalDto,
  OpenCashRegisterDto,
  QuoteCashFeeDto,
  UpdateCashAgentStatusDto,
} from "./dto/agent.dto.js";
import { canTransitionCashAgent } from "./agent-policy.js";
import { calculateCashFee } from "./cash-fee-policy.js";
import { consumeCashDailyLimit } from "./cash-limit-counter.js";
import { isCashAmountWithinLimit } from "./cash-limit-policy.js";
import {
  buildCashLifecycleNotification,
  buildCashOperationNotification,
} from "./cash-notification.js";
import { isCashReceiptVerificationCode, serializeCashReceipt } from "./cash-receipt.js";

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function cashDepositRequestHash(input: CreateCashDepositDto) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.customerWalletId,
        input.amount,
        input.currencyCode,
        input.countryCode,
        input.environment,
        input.description,
      ]),
    )
    .digest("hex");
}

function cashHeaderKey(header: unknown, bodyKey: string) {
  const key = requireIdempotencyKey(header);
  if (key !== bodyKey) throw new ConflictException("Header and body idempotency keys must match");
  // Reserve this prefix so a caller cannot alias another request's storage key.
  if (key.startsWith("cash-p2:"))
    throw new BadRequestException("Reserved cash idempotency key prefix");
  return key;
}

function assertCashReplay(
  existing: {
    initiatedByUserId: string;
    requestHash: string;
    status: string;
    ledgerTransactionId: string | null;
  },
  userId: string,
  requestHash: string,
) {
  if (
    existing.initiatedByUserId !== userId ||
    existing.requestHash !== requestHash ||
    existing.status !== "COMPLETED" ||
    existing.ledgerTransactionId === null
  )
    throw new ConflictException("Cash operation is not eligible for this replay");
}

@Injectable()
export class AgentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationService,
  ) {}

  async createFeeRule(input: CreateCashFeeRuleDto, actorUserId: string) {
    const effectiveFrom = new Date(input.effectiveFrom);
    const effectiveTo = input.effectiveTo === undefined ? null : new Date(input.effectiveTo);
    if (
      Number.isNaN(effectiveFrom.valueOf()) ||
      (effectiveTo !== null && Number.isNaN(effectiveTo.valueOf()))
    )
      throw new BadRequestException("Fee rule dates are invalid");
    if (effectiveTo !== null && effectiveTo <= effectiveFrom)
      throw new BadRequestException("Fee rule end date must be after its start date");
    const minimum = input.minimumFeeAmount === undefined ? null : BigInt(input.minimumFeeAmount);
    const maximum = input.maximumFeeAmount === undefined ? null : BigInt(input.maximumFeeAmount);
    if (minimum !== null && maximum !== null && minimum > maximum)
      throw new BadRequestException("Minimum fee cannot exceed maximum fee");

    return this.prisma.$transaction(
      async (database) => {
        const accounts = await database.ledgerAccount.findMany({
          where: {
            id: { in: [input.feeRevenueLedgerAccountId, input.commissionExpenseAccountId] },
            currencyCode: input.currencyCode,
            countryCode: input.countryCode,
            environment: input.environment,
            status: "ACTIVE",
          },
        });
        const revenue = accounts.find((account) => account.id === input.feeRevenueLedgerAccountId);
        const expense = accounts.find((account) => account.id === input.commissionExpenseAccountId);
        if (revenue?.type !== "REVENUE" || revenue.normalBalance !== "CREDIT")
          throw new BadRequestException(
            "Fee revenue account must be an active credit REVENUE account",
          );
        if (expense?.type !== "EXPENSE" || expense.normalBalance !== "DEBIT")
          throw new BadRequestException(
            "Commission account must be an active debit EXPENSE account",
          );
        const latest = await database.cashFeeRule.findFirst({
          where: {
            operationType: input.operationType,
            countryCode: input.countryCode,
            currencyCode: input.currencyCode,
            environment: input.environment,
          },
          orderBy: { ruleVersion: "desc" },
        });
        const rule = await database.cashFeeRule.create({
          data: {
            publicReference: `fee_${randomUUID().replaceAll("-", "")}`,
            operationType: input.operationType,
            countryCode: input.countryCode,
            currencyCode: input.currencyCode,
            environment: input.environment,
            ruleVersion: (latest?.ruleVersion ?? 0) + 1,
            fixedFeeAmount: BigInt(input.fixedFeeAmount),
            variableFeeBps: input.variableFeeBps,
            minimumFeeAmount: minimum,
            maximumFeeAmount: maximum,
            agentCommissionBps: input.agentCommissionBps,
            feeRevenueLedgerAccountId: input.feeRevenueLedgerAccountId,
            commissionExpenseAccountId: input.commissionExpenseAccountId,
            effectiveFrom,
            effectiveTo,
            reason: input.reason,
            createdByUserId: actorUserId,
          },
        });
        await database.accessAudit.create({
          data: {
            actorUserId,
            action: "agent.fee_rule.create",
            targetType: "CashFeeRule",
            targetId: rule.id,
            reason: input.reason,
            newValue: { status: rule.status, ruleVersion: rule.ruleVersion },
          },
        });
        return this.serializeFeeRule(rule);
      },
      { isolationLevel: "Serializable" },
    );
  }

  async activateFeeRule(ruleId: string, actorUserId: string) {
    return this.prisma.$transaction(
      async (database) => {
        const rule = await database.cashFeeRule.findUnique({ where: { id: ruleId } });
        if (rule === null) throw new NotFoundException("Cash fee rule not found");
        if (rule.status !== "DRAFT")
          throw new ConflictException("Only a draft fee rule can be activated");
        if (rule.createdByUserId === actorUserId)
          throw new BadRequestException("Fee rule approval requires a distinct user");
        const now = new Date();
        if (rule.effectiveFrom > now || (rule.effectiveTo !== null && rule.effectiveTo <= now))
          throw new BadRequestException("Fee rule must be effective when it is activated");
        await database.cashFeeRule.updateMany({
          where: {
            operationType: rule.operationType,
            countryCode: rule.countryCode,
            currencyCode: rule.currencyCode,
            environment: rule.environment,
            status: "ACTIVE",
          },
          data: { status: "RETIRED", effectiveTo: now },
        });
        const active = await database.cashFeeRule.update({
          where: { id: rule.id },
          data: { status: "ACTIVE", approvedByUserId: actorUserId, approvedAt: now },
        });
        await database.accessAudit.create({
          data: {
            actorUserId,
            action: "agent.fee_rule.activate",
            targetType: "CashFeeRule",
            targetId: rule.id,
            reason: rule.reason,
            previousValue: { status: rule.status },
            newValue: { status: active.status, ruleVersion: active.ruleVersion },
          },
        });
        return this.serializeFeeRule(active);
      },
      { isolationLevel: "Serializable" },
    );
  }

  listFeeRules() {
    return this.prisma.cashFeeRule
      .findMany({ orderBy: [{ createdAt: "desc" }], take: 100 })
      .then((rules) => rules.map((rule) => this.serializeFeeRule(rule)));
  }

  async quoteFee(input: QuoteCashFeeDto) {
    const now = new Date();
    const rule = await this.prisma.cashFeeRule.findFirst({
      where: {
        operationType: input.operationType,
        countryCode: input.countryCode,
        currencyCode: input.currencyCode,
        environment: input.environment,
        status: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      orderBy: { ruleVersion: "desc" },
    });
    if (rule === null) throw new NotFoundException("No active cash fee rule matches this context");
    const quote = calculateCashFee(BigInt(input.amount), rule);
    return {
      ruleId: rule.id,
      ruleVersion: rule.ruleVersion,
      operationType: rule.operationType,
      currencyCode: rule.currencyCode,
      amount: quote.amount.toString(),
      feeAmount: quote.feeAmount.toString(),
      agentCommissionAmount: quote.agentCommissionAmount.toString(),
      mansaRevenueAmount: quote.mansaRevenueAmount.toString(),
      totalCustomerDebit: quote.totalCustomerDebit.toString(),
      effectiveFrom: rule.effectiveFrom,
      effectiveTo: rule.effectiveTo,
    };
  }

  private async resolveActiveFeeRule(
    database: Prisma.TransactionClient,
    operationType: "DEPOSIT" | "WITHDRAWAL",
    countryCode: string,
    currencyCode: string,
    environment: string,
  ) {
    const now = new Date();
    const rule = await database.cashFeeRule.findFirst({
      where: {
        operationType,
        countryCode,
        currencyCode,
        environment,
        status: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      orderBy: { ruleVersion: "desc" },
    });
    if (rule === null) throw new BadRequestException("An active cash fee rule is required");
    return rule;
  }

  private serializeFeeRule<
    T extends {
      fixedFeeAmount: bigint;
      minimumFeeAmount: bigint | null;
      maximumFeeAmount: bigint | null;
    },
  >(rule: T) {
    return {
      ...rule,
      fixedFeeAmount: rule.fixedFeeAmount.toString(),
      minimumFeeAmount: rule.minimumFeeAmount?.toString() ?? null,
      maximumFeeAmount: rule.maximumFeeAmount?.toString() ?? null,
    };
  }

  async createLimitRule(input: CreateCashLimitRuleDto, actorUserId: string) {
    const effectiveFrom = new Date(input.effectiveFrom);
    const effectiveTo = input.effectiveTo === undefined ? null : new Date(input.effectiveTo);
    const minimumAmount = BigInt(input.minimumAmount);
    const maximumAmount = BigInt(input.maximumAmount);
    const dailyAmountLimit =
      input.dailyAmountLimit === undefined ? null : BigInt(input.dailyAmountLimit);
    if (
      Number.isNaN(effectiveFrom.valueOf()) ||
      (effectiveTo !== null && Number.isNaN(effectiveTo.valueOf()))
    )
      throw new BadRequestException("Limit rule dates are invalid");
    if (effectiveTo !== null && effectiveTo <= effectiveFrom)
      throw new BadRequestException("Limit rule end date must be after its start date");
    if (minimumAmount > maximumAmount)
      throw new BadRequestException("Minimum amount cannot exceed maximum amount");
    if (dailyAmountLimit !== null && maximumAmount > dailyAmountLimit)
      throw new BadRequestException("Maximum amount cannot exceed the daily amount limit");

    return this.prisma.$transaction(
      async (database) => {
        const latest = await database.cashLimitRule.findFirst({
          where: {
            operationType: input.operationType,
            countryCode: input.countryCode,
            currencyCode: input.currencyCode,
            environment: input.environment,
          },
          orderBy: { ruleVersion: "desc" },
        });
        const rule = await database.cashLimitRule.create({
          data: {
            publicReference: `lim_${randomUUID().replaceAll("-", "")}`,
            operationType: input.operationType,
            countryCode: input.countryCode,
            currencyCode: input.currencyCode,
            environment: input.environment,
            minimumAmount,
            maximumAmount,
            dailyAmountLimit,
            dailyCountLimit: input.dailyCountLimit ?? null,
            timeZone: input.timeZone,
            effectiveFrom,
            effectiveTo,
            reason: input.reason,
            ruleVersion: (latest?.ruleVersion ?? 0) + 1,
            createdByUserId: actorUserId,
          },
        });
        await database.accessAudit.create({
          data: {
            actorUserId,
            action: "limits.policy.create",
            targetType: "CashLimitRule",
            targetId: rule.id,
            reason: input.reason,
            newValue: { status: rule.status, ruleVersion: rule.ruleVersion },
          },
        });
        return this.serializeLimitRule(rule);
      },
      { isolationLevel: "Serializable" },
    );
  }

  async activateLimitRule(ruleId: string, actorUserId: string) {
    return this.prisma.$transaction(
      async (database) => {
        const rule = await database.cashLimitRule.findUnique({ where: { id: ruleId } });
        if (rule === null) throw new NotFoundException("Cash limit rule not found");
        if (rule.status !== "DRAFT")
          throw new ConflictException("Only a draft limit rule can be activated");
        if (rule.createdByUserId === actorUserId)
          throw new BadRequestException("Limit rule approval requires a distinct user");
        const now = new Date();
        if (rule.effectiveFrom > now || (rule.effectiveTo !== null && rule.effectiveTo <= now))
          throw new BadRequestException("Limit rule must be effective when it is activated");
        await database.cashLimitRule.updateMany({
          where: {
            operationType: rule.operationType,
            countryCode: rule.countryCode,
            currencyCode: rule.currencyCode,
            environment: rule.environment,
            status: "ACTIVE",
          },
          data: { status: "RETIRED", effectiveTo: now },
        });
        const active = await database.cashLimitRule.update({
          where: { id: rule.id },
          data: { status: "ACTIVE", approvedByUserId: actorUserId, approvedAt: now },
        });
        await database.accessAudit.create({
          data: {
            actorUserId,
            action: "limits.policy.approve",
            targetType: "CashLimitRule",
            targetId: rule.id,
            reason: rule.reason,
            previousValue: { status: rule.status },
            newValue: { status: active.status, ruleVersion: active.ruleVersion },
          },
        });
        return this.serializeLimitRule(active);
      },
      { isolationLevel: "Serializable" },
    );
  }

  listLimitRules() {
    return this.prisma.cashLimitRule
      .findMany({ orderBy: [{ createdAt: "desc" }], take: 100 })
      .then((rules) => rules.map((rule) => this.serializeLimitRule(rule)));
  }

  private async resolveActiveLimitRule(
    database: Prisma.TransactionClient,
    operationType: "DEPOSIT" | "WITHDRAWAL",
    countryCode: string,
    currencyCode: string,
    environment: string,
    amount: bigint,
  ) {
    const now = new Date();
    const rule = await database.cashLimitRule.findFirst({
      where: {
        operationType,
        countryCode,
        currencyCode,
        environment,
        status: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      orderBy: { ruleVersion: "desc" },
    });
    if (rule === null) throw new BadRequestException("An active cash limit rule is required");
    if (!isCashAmountWithinLimit(amount, rule))
      throw new BadRequestException("Cash operation amount exceeds the applicable limits");
    return rule;
  }

  private serializeLimitRule<
    T extends { minimumAmount: bigint; maximumAmount: bigint; dailyAmountLimit: bigint | null },
  >(rule: T) {
    return {
      ...rule,
      minimumAmount: rule.minimumAmount.toString(),
      maximumAmount: rule.maximumAmount.toString(),
      dailyAmountLimit: rule.dailyAmountLimit?.toString() ?? null,
    };
  }

  async create(input: CreateCashAgentDto, actorUserId: string) {
    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const user = await transaction.user.findUnique({
            where: { id: input.ownerUserId },
            include: { kycProfile: true },
          });
          if (user === null) throw new NotFoundException("User not found");
          if (user.status !== "ACTIVE") throw new BadRequestException("Agent owner must be active");
          if (user.countryCode !== input.countryCode)
            throw new BadRequestException("Agent country must match owner country");
          if (user.kycProfile?.status !== "APPROVED")
            throw new BadRequestException("Agent owner must have an approved KYC");

          const agent = await transaction.cashAgent.create({
            data: {
              publicReference: `agt_${randomUUID().replaceAll("-", "")}`,
              ownerUserId: input.ownerUserId,
              type: input.type,
              countryCode: input.countryCode,
              environment: input.environment,
              statusReason: input.reason,
            },
          });
          await transaction.entitlementGrant.create({
            data: {
              userId: input.ownerUserId,
              code: "agent.access",
              countryCode: input.countryCode,
              environment: input.environment,
              reason: "Cash Agent enrollment",
            },
          });
          const ledgerAccount = await transaction.ledgerAccount.create({
            data: {
              publicReference: `led_acc_${randomUUID().replaceAll("-", "")}`,
              ownerType: "TECHNICAL",
              ownerId: agent.id,
              type: "LIABILITY",
              subtype: "AGENT_FLOAT",
              currencyCode: input.currencyCode,
              countryCode: input.countryCode,
              environment: input.environment,
              normalBalance: "CREDIT",
            },
          });
          await transaction.cashAgentFloatAccount.create({
            data: {
              cashAgentId: agent.id,
              ledgerAccountId: ledgerAccount.id,
              currencyCode: input.currencyCode,
            },
          });
          await transaction.cashNetworkAudit.create({
            data: {
              cashAgentId: agent.id,
              actorUserId,
              action: "agent.create",
              reason: input.reason,
              newValue: {
                status: agent.status,
                type: agent.type,
                currencyCode: input.currencyCode,
              },
            },
          });
          return transaction.cashAgent.findUniqueOrThrow({
            where: { id: agent.id },
            include: { floatAccounts: { include: { ledgerAccount: true } } },
          });
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isUniqueConstraintError(error))
        throw new ConflictException("User already owns a Cash Agent");
      throw error;
    }
  }

  list() {
    return this.prisma.cashAgent.findMany({
      include: { floatAccounts: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async get(agentId: string) {
    const agent = await this.prisma.cashAgent.findUnique({
      where: { id: agentId },
      include: { floatAccounts: { include: { ledgerAccount: true } } },
    });
    if (agent === null) throw new NotFoundException("Cash Agent not found");
    return agent;
  }

  async updateStatus(agentId: string, input: UpdateCashAgentStatusDto, actorUserId: string) {
    return this.prisma.$transaction(
      async (transaction) => {
        const agent = await transaction.cashAgent.findUnique({ where: { id: agentId } });
        if (agent === null) throw new NotFoundException("Cash Agent not found");
        if (!canTransitionCashAgent(agent.status, input.status))
          throw new BadRequestException("Cash Agent status transition is not allowed");
        const result = await transaction.cashAgent.updateMany({
          where: { id: agentId, version: input.expectedVersion },
          data: {
            status: input.status,
            statusReason: input.reason,
            version: { increment: 1 },
            activatedAt: input.status === "ACTIVE" ? new Date() : agent.activatedAt,
            suspendedAt: input.status === "SUSPENDED" ? new Date() : null,
            closedAt: input.status === "CLOSED" ? new Date() : null,
          },
        });
        if (result.count !== 1) throw new ConflictException("Cash Agent was modified concurrently");
        await transaction.cashAgentFloatAccount.updateMany({
          where: { cashAgentId: agentId },
          data: {
            status:
              input.status === "ACTIVE"
                ? "ACTIVE"
                : input.status === "CLOSED"
                  ? "CLOSED"
                  : "SUSPENDED",
          },
        });
        await transaction.cashNetworkAudit.create({
          data: {
            cashAgentId: agentId,
            actorUserId,
            action: "agent.status.update",
            reason: input.reason,
            previousValue: { status: agent.status, version: agent.version },
            newValue: { status: input.status, version: agent.version + 1 },
          },
        });
        return transaction.cashAgent.findUniqueOrThrow({
          where: { id: agentId },
          include: { floatAccounts: true },
        });
      },
      { isolationLevel: "Serializable" },
    );
  }

  async getSelfFloat(userId: string) {
    const agent = await this.prisma.cashAgent.findUnique({
      where: { ownerUserId: userId },
      include: { floatAccounts: true },
    });
    if (agent === null) throw new NotFoundException("Cash Agent not found");
    const positions = await Promise.all(
      agent.floatAccounts.map(async (account) => {
        const totals = await this.prisma.ledgerEntry.groupBy({
          by: ["direction"],
          where: { accountId: account.ledgerAccountId, status: "POSTED" },
          _sum: ledgerBalanceSum,
        });
        return {
          id: account.id,
          currencyCode: account.currencyCode,
          status: account.status,
          availableAmount: wholeLedgerBalance(totals, "DEBIT").toString(),
          exactAccountingBalance: exactLedgerBalance(totals, "DEBIT"),
          reservedAmount: "0",
        };
      }),
    );
    return { agentId: agent.id, agentStatus: agent.status, positions };
  }

  listAudit() {
    return this.prisma.cashNetworkAudit.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }

  async openCashRegister(input: OpenCashRegisterDto, userId: string) {
    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const agent = await transaction.cashAgent.findUnique({ where: { ownerUserId: userId } });
          if (agent === null) throw new NotFoundException("Cash Agent not found");
          if (agent.status !== "ACTIVE") throw new BadRequestException("Cash Agent must be active");
          const amount = BigInt(input.openingAmount);
          const register = await transaction.cashAgentCashRegister.create({
            data: {
              publicReference: `cash_reg_${randomUUID().replaceAll("-", "")}`,
              cashAgentId: agent.id,
              currencyCode: input.currencyCode,
              openingAmount: amount,
              theoreticalAmount: amount,
              ...(input.denominations === undefined
                ? {}
                : { openingDenominations: input.denominations as Prisma.InputJsonValue }),
              openedByUserId: userId,
              declarations: {
                create: {
                  declaredByUserId: userId,
                  type: "OPENING",
                  amount,
                  ...(input.denominations === undefined
                    ? {}
                    : { denominations: input.denominations as Prisma.InputJsonValue }),
                },
              },
            },
          });
          await transaction.cashNetworkAudit.create({
            data: {
              cashAgentId: agent.id,
              actorUserId: userId,
              action: "agent.cash_register.open",
              newValue: {
                registerId: register.id,
                currencyCode: input.currencyCode,
                openingAmount: input.openingAmount,
              },
            },
          });
          return this.serializeRegister(register);
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isUniqueConstraintError(error))
        throw new ConflictException("A cash register is already open for this currency");
      throw error;
    }
  }

  async declareCash(input: DeclareCashRegisterDto, userId: string) {
    return this.prisma.$transaction(
      async (transaction) => {
        const register = await transaction.cashAgentCashRegister.findFirst({
          where: { cashAgent: { ownerUserId: userId }, status: "OPEN" },
          orderBy: { openedAt: "desc" },
        });
        if (register === null) throw new NotFoundException("Open cash register not found");
        const declaration = await transaction.cashAgentCashDeclaration.create({
          data: {
            cashRegisterId: register.id,
            declaredByUserId: userId,
            type: "INTERIM",
            amount: BigInt(input.amount),
            ...(input.denominations === undefined
              ? {}
              : { denominations: input.denominations as Prisma.InputJsonValue }),
            ...(input.note === undefined ? {} : { note: input.note }),
          },
        });
        await transaction.cashNetworkAudit.create({
          data: {
            cashAgentId: register.cashAgentId,
            actorUserId: userId,
            action: "agent.cash_register.declare",
            newValue: {
              registerId: register.id,
              declarationId: declaration.id,
              amount: input.amount,
            },
          },
        });
        return { ...declaration, amount: declaration.amount.toString() };
      },
      { isolationLevel: "Serializable" },
    );
  }

  async closeCashRegister(input: CloseCashRegisterDto, userId: string) {
    return this.prisma.$transaction(
      async (transaction) => {
        const register = await transaction.cashAgentCashRegister.findFirst({
          where: { cashAgent: { ownerUserId: userId }, status: "OPEN" },
          orderBy: { openedAt: "desc" },
        });
        if (register === null) throw new NotFoundException("Open cash register not found");
        const declaredAmount = BigInt(input.amount);
        const varianceAmount = declaredAmount - register.theoreticalAmount;
        const result = await transaction.cashAgentCashRegister.updateMany({
          where: { id: register.id, status: "OPEN", version: input.expectedVersion },
          data: {
            status: "CLOSED",
            declaredClosingAmount: declaredAmount,
            varianceAmount,
            ...(input.denominations === undefined
              ? {}
              : { closingDenominations: input.denominations as Prisma.InputJsonValue }),
            closingReason: input.reason,
            closedByUserId: userId,
            closedAt: new Date(),
            version: { increment: 1 },
          },
        });
        if (result.count !== 1)
          throw new ConflictException("Cash register was modified concurrently");
        await transaction.cashAgentCashDeclaration.create({
          data: {
            cashRegisterId: register.id,
            declaredByUserId: userId,
            type: "CLOSING",
            amount: declaredAmount,
            ...(input.denominations === undefined
              ? {}
              : { denominations: input.denominations as Prisma.InputJsonValue }),
            note: input.reason,
          },
        });
        await transaction.cashNetworkAudit.create({
          data: {
            cashAgentId: register.cashAgentId,
            actorUserId: userId,
            action: "agent.cash_register.close",
            reason: input.reason,
            previousValue: {
              status: register.status,
              theoreticalAmount: register.theoreticalAmount.toString(),
            },
            newValue: {
              status: "CLOSED",
              declaredAmount: input.amount,
              varianceAmount: varianceAmount.toString(),
            },
          },
        });
        const closed = await transaction.cashAgentCashRegister.findUniqueOrThrow({
          where: { id: register.id },
        });
        return this.serializeRegister(closed);
      },
      { isolationLevel: "Serializable" },
    );
  }

  private serializeRegister<
    T extends {
      openingAmount: bigint;
      theoreticalAmount: bigint;
      declaredClosingAmount: bigint | null;
      varianceAmount: bigint | null;
    },
  >(register: T) {
    return {
      ...register,
      openingAmount: register.openingAmount.toString(),
      theoreticalAmount: register.theoreticalAmount.toString(),
      declaredClosingAmount: register.declaredClosingAmount?.toString() ?? null,
      varianceAmount: register.varianceAmount?.toString() ?? null,
    };
  }

  async createCashDepositIdempotent(
    input: CreateCashDepositDto,
    userId: string,
    headerKey: unknown,
  ) {
    const key = cashHeaderKey(headerKey, input.idempotencyKey);
    const agent = await this.prisma.cashAgent.findUnique({ where: { ownerUserId: userId } });
    if (agent === null) throw new NotFoundException("Cash Agent not found");
    if (agent.status !== "ACTIVE") throw new BadRequestException("Cash Agent must be active");
    if (agent.countryCode !== input.countryCode || agent.environment !== input.environment)
      throw new BadRequestException("Cash Agent context does not match deposit");
    return this.cashFinancialResponse(
      {
        userId,
        route: "POST /v1/agent/deposits",
        key,
        request: {
          cashAgentId: agent.id,
          customerWalletId: input.customerWalletId,
          amount: input.amount,
          currencyCode: input.currencyCode,
          countryCode: input.countryCode,
          environment: input.environment,
          description: input.description,
          idempotencyKey: key,
        },
      },
      (database) =>
        this.createCashDepositWithClient(
          database,
          input,
          userId,
          cashDepositRequestHash(input),
          this.cashStorageKey(userId, "deposit", key),
        ),
    );
  }

  async executeCashWithdrawalIdempotent(
    input: ExecuteCashWithdrawalDto,
    userId: string,
    headerKey: unknown,
  ) {
    const key = cashHeaderKey(headerKey, input.idempotencyKey);
    const tokenHash = createHash("sha256").update(input.authorizationToken).digest("hex");
    const authorization = await this.prisma.cashWithdrawalAuthorization.findUnique({
      where: { tokenHash },
      include: { cashAgent: true },
    });
    if (authorization === null) throw new BadRequestException("Invalid withdrawal authorization");
    if (
      authorization.cashAgent.ownerUserId !== userId ||
      authorization.cashAgent.status !== "ACTIVE"
    )
      throw new BadRequestException("Withdrawal authorization does not belong to this Agent");
    return this.cashFinancialResponse(
      {
        userId,
        route: "POST /v1/agent/withdrawals",
        key,
        request: {
          authorizationId: authorization.id,
          cashAgentId: authorization.cashAgentId,
          environment: authorization.environment,
          description: input.description,
          idempotencyKey: key,
        },
      },
      (database) =>
        this.executeCashWithdrawalWithClient(
          database,
          input,
          userId,
          tokenHash,
          this.cashStorageKey(userId, "withdrawal", key),
        ),
    );
  }

  private cashStorageKey(userId: string, operation: string, key: string) {
    return (
      "cash-p2:" +
      createHash("sha256")
        .update(JSON.stringify([userId, operation, key]))
        .digest("hex")
    );
  }

  private async cashFinancialResponse(
    context: FinancialIdempotencyContext,
    operation: (database: Prisma.TransactionClient) => Promise<object>,
  ) {
    try {
      const response = await withSerializationRetry(() =>
        executeFinancialIdempotency(
          this.prisma,
          context,
          async (database) => {
            const result = await operation(database);
            const json = JSON.stringify(
              { ...result, idempotencyKey: context.key },
              (_name, value: unknown) => (typeof value === "bigint" ? value.toString() : value),
            );
            return { status: 201, body: JSON.parse(json) as Prisma.JsonValue };
          },
          "Serializable",
        ),
      );
      return response.body;
    } catch (error) {
      if (isSerializationConflict(error) || isUniqueConstraintError(error))
        throw new ConflictException("Cash operation is being processed; retry the same request");
      throw error;
    }
  }

  async createCashDeposit(input: CreateCashDepositDto, userId: string) {
    const requestHash = cashDepositRequestHash(input);
    const existing = await this.prisma.cashDeposit.findUnique({
      where: {
        environment_idempotencyKey: {
          environment: input.environment,
          idempotencyKey: input.idempotencyKey,
        },
      },
    });
    if (existing !== null) {
      assertCashReplay(existing, userId, requestHash);
      return this.serializeDeposit(existing);
    }
    try {
      return await this.prisma.$transaction(
        (database) => this.createCashDepositWithClient(database, input, userId, requestHash),
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error;
      const concurrent = await this.prisma.cashDeposit.findUnique({
        where: {
          environment_idempotencyKey: {
            environment: input.environment,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (concurrent === null) throw error;
      assertCashReplay(concurrent, userId, requestHash);
      return this.serializeDeposit(concurrent);
    }
  }

  private async createCashDepositWithClient(
    database: Prisma.TransactionClient,
    input: CreateCashDepositDto,
    userId: string,
    requestHash: string,
    storageKey = input.idempotencyKey,
  ) {
    const legacy = await database.cashDeposit.findUnique({
      where: {
        environment_idempotencyKey: {
          environment: input.environment,
          idempotencyKey: input.idempotencyKey,
        },
      },
    });
    if (
      legacy !== null &&
      (legacy.initiatedByUserId === userId || storageKey === input.idempotencyKey)
    ) {
      assertCashReplay(legacy, userId, requestHash);
      return this.serializeDeposit(legacy);
    }
    const scopedKey = this.cashStorageKey(userId, "deposit", input.idempotencyKey);
    if (scopedKey !== input.idempotencyKey) {
      const stored = await database.cashDeposit.findUnique({
        where: {
          environment_idempotencyKey: {
            environment: input.environment,
            idempotencyKey: scopedKey,
          },
        },
      });
      if (stored !== null) {
        assertCashReplay(stored, userId, requestHash);
        return this.serializeDeposit(stored);
      }
    }
    const agent = await database.cashAgent.findUnique({ where: { ownerUserId: userId } });
    if (agent === null) throw new NotFoundException("Cash Agent not found");
    if (agent.status !== "ACTIVE") throw new BadRequestException("Cash Agent must be active");
    if (agent.countryCode !== input.countryCode || agent.environment !== input.environment)
      throw new BadRequestException("Cash Agent context does not match deposit");
    const [float, register, wallet] = await Promise.all([
      database.cashAgentFloatAccount.findUnique({
        where: {
          cashAgentId_currencyCode: {
            cashAgentId: agent.id,
            currencyCode: input.currencyCode,
          },
        },
      }),
      database.cashAgentCashRegister.findFirst({
        where: { cashAgentId: agent.id, currencyCode: input.currencyCode, status: "OPEN" },
      }),
      database.wallet.findUnique({
        where: { id: input.customerWalletId },
        include: { ownerUser: { include: { kycProfile: true } } },
      }),
    ]);
    if (float?.status !== "ACTIVE") throw new BadRequestException("Agent float is unavailable");
    if (register === null) throw new BadRequestException("An open cash register is required");
    if (
      wallet?.currencyCode !== input.currencyCode ||
      wallet.countryCode !== input.countryCode ||
      wallet.environment !== input.environment
    )
      throw new BadRequestException("Customer wallet context does not match deposit");
    if (
      wallet.status !== "ACTIVE" ||
      wallet.ownerUser?.status !== "ACTIVE" ||
      wallet.ownerUser.kycProfile?.status !== "APPROVED"
    )
      throw new BadRequestException("Customer wallet is not eligible for cash deposit");
    const feeRule = await this.resolveActiveFeeRule(
      database,
      "DEPOSIT",
      input.countryCode,
      input.currencyCode,
      input.environment,
    );
    const limitRule = await this.resolveActiveLimitRule(
      database,
      "DEPOSIT",
      input.countryCode,
      input.currencyCode,
      input.environment,
      BigInt(input.amount),
    );
    const fee = calculateCashFee(BigInt(input.amount), feeRule);
    if (fee.feeAmount >= fee.amount)
      throw new BadRequestException("Cash deposit fee must be lower than its amount");
    await consumeCashDailyLimit(database, limitRule, wallet.id, BigInt(input.amount));
    const balances = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: float.ledgerAccountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    if (!hasSufficientExactLedgerBalance(balances, BigInt(input.amount)))
      throw new BadRequestException("Insufficient Agent float");
    const deposit = await database.cashDeposit.create({
      data: {
        publicReference: `dep_${randomUUID().replaceAll("-", "")}`,
        cashAgentId: agent.id,
        cashRegisterId: register.id,
        customerWalletId: wallet.id,
        initiatedByUserId: userId,
        status: "PROCESSING",
        amount: BigInt(input.amount),
        feeRuleId: feeRule.id,
        feeRuleVersion: feeRule.ruleVersion,
        limitRuleId: limitRule.id,
        limitRuleVersion: limitRule.ruleVersion,
        feeAmount: fee.feeAmount,
        agentCommissionAmount: fee.agentCommissionAmount,
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
        idempotencyKey: storageKey,
        requestHash,
        description: input.description,
      },
    });
    const ledgerTransaction = await this.ledger.postTransactionWithClient(
      database,
      {
        journalCode: "GENERAL",
        type: "AGENT_CASH_DEPOSIT",
        businessReference: deposit.publicReference,
        idempotencyKey: `cash-deposit:${storageKey}`,
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
        description: input.description,
        correlationId: deposit.id,
        source: "cash-agent-service",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: float.ledgerAccountId,
            direction: "DEBIT",
            amount: input.amount,
            label: input.description,
          },
          {
            accountId: wallet.ledgerAccountId,
            direction: "CREDIT",
            amount: (fee.amount - fee.feeAmount).toString(),
            label: input.description,
          },
          ...(fee.feeAmount === 0n
            ? []
            : [
                {
                  accountId: feeRule.feeRevenueLedgerAccountId,
                  direction: "CREDIT" as const,
                  amount: fee.feeAmount.toString(),
                  label: "Frais dépôt Agent",
                },
              ]),
          ...(fee.agentCommissionAmount === 0n
            ? []
            : [
                {
                  accountId: feeRule.commissionExpenseAccountId,
                  direction: "DEBIT" as const,
                  amount: fee.agentCommissionAmount.toString(),
                  label: "Charge commission Agent",
                },
                {
                  accountId: float.ledgerAccountId,
                  direction: "CREDIT" as const,
                  amount: fee.agentCommissionAmount.toString(),
                  label: "Commission Agent",
                },
              ]),
        ],
      },
      userId,
    );
    if (!isPostedLedgerResult(ledgerTransaction))
      throw new ConflictException("Ledger transaction could not be reloaded");
    await database.cashAgentCashRegister.update({
      where: { id: register.id },
      data: {
        theoreticalAmount: { increment: BigInt(input.amount) },
        version: { increment: 1 },
      },
    });
    const completed = await database.cashDeposit.update({
      where: { id: deposit.id },
      data: {
        status: "COMPLETED",
        ledgerTransactionId: ledgerTransaction.id,
        completedAt: new Date(),
      },
    });
    await database.cashNetworkAudit.create({
      data: {
        cashAgentId: agent.id,
        actorUserId: userId,
        action: "agent.cash_deposit.complete",
        newValue: {
          depositId: completed.id,
          amount: input.amount,
          feeAmount: fee.feeAmount.toString(),
          agentCommissionAmount: fee.agentCommissionAmount.toString(),
          feeRuleId: feeRule.id,
          ledgerTransactionId: ledgerTransaction.id,
        },
      },
    });
    const receipt = await database.cashReceipt.create({
      data: {
        publicReference: `rcp_${randomUUID().replaceAll("-", "")}`,
        verificationCode: randomBytes(32).toString("base64url"),
        operationType: "DEPOSIT",
        cashAgentId: agent.id,
        customerUserId: wallet.ownerUser.id,
        cashDepositId: completed.id,
        amount: completed.amount,
        feeAmount: completed.feeAmount,
        agentCommissionAmount: completed.agentCommissionAmount,
        customerAmount: completed.amount - completed.feeAmount,
        currencyCode: completed.currencyCode,
        countryCode: completed.countryCode,
        environment: completed.environment,
      },
    });
    await database.cashNetworkAudit.create({
      data: {
        cashAgentId: agent.id,
        actorUserId: userId,
        action: "agent.cash_receipt.issue",
        newValue: {
          receiptId: receipt.id,
          receiptReference: receipt.publicReference,
          operationType: receipt.operationType,
          operationId: completed.id,
        },
      },
    });
    await this.notifications.createWithClient(
      database,
      buildCashOperationNotification({
        operationType: "DEPOSIT",
        operationId: completed.id,
        operationReference: completed.publicReference,
        receiptReference: receipt.publicReference,
        recipientUserId: wallet.ownerUser.id,
        amount: completed.amount,
        feeAmount: completed.feeAmount,
        customerAmount: completed.amount - completed.feeAmount,
        currencyCode: completed.currencyCode,
        countryCode: completed.countryCode,
        environment: completed.environment,
      }),
      userId,
    );
    return this.serializeDeposit(completed);
  }

  listSelfTransactions(userId: string) {
    return Promise.all([
      this.prisma.cashDeposit.findMany({
        where: { initiatedBy: { id: userId } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      this.prisma.cashWithdrawal.findMany({
        where: { initiatedBy: { id: userId } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]).then(([deposits, withdrawals]) => ({
      deposits: deposits.map((item) => this.serializeDeposit(item)),
      withdrawals: withdrawals.map((item) => this.serializeWithdrawal(item)),
    }));
  }

  listSelfReceipts(userId: string) {
    return this.prisma.cashReceipt
      .findMany({
        where: { cashAgent: { ownerUserId: userId } },
        include: { cashAgent: true, customer: { include: { profile: true } } },
        orderBy: { issuedAt: "desc" },
        take: 100,
      })
      .then((receipts) => receipts.map((receipt) => serializeCashReceipt(receipt)));
  }

  async getSelfReceipt(receiptId: string, userId: string) {
    const receipt = await this.prisma.cashReceipt.findFirst({
      where: { id: receiptId, cashAgent: { ownerUserId: userId } },
      include: { cashAgent: true, customer: { include: { profile: true } } },
    });
    if (receipt === null) throw new NotFoundException("Cash receipt not found");
    return serializeCashReceipt(receipt);
  }

  async verifyReceipt(verificationCode: string) {
    if (!isCashReceiptVerificationCode(verificationCode))
      throw new NotFoundException("Cash receipt not found");
    const receipt = await this.prisma.cashReceipt.findUnique({
      where: { verificationCode },
      include: { cashAgent: true, customer: { include: { profile: true } } },
    });
    if (receipt === null) throw new NotFoundException("Cash receipt not found");
    return { verification: "VALID", receipt: serializeCashReceipt(receipt) };
  }

  private serializeDeposit<
    T extends { amount: bigint; feeAmount: bigint; agentCommissionAmount: bigint },
  >(deposit: T) {
    return {
      ...deposit,
      amount: deposit.amount.toString(),
      feeAmount: deposit.feeAmount.toString(),
      agentCommissionAmount: deposit.agentCommissionAmount.toString(),
    };
  }

  async authorizeCashWithdrawal(input: AuthorizeCashWithdrawalDto, userId: string) {
    return this.prisma.$transaction(
      async (database) => {
        const [agent, wallet] = await Promise.all([
          database.cashAgent.findUnique({ where: { publicReference: input.agentReference } }),
          database.wallet.findFirst({
            where: { id: input.customerWalletId, ownerUserId: userId },
            include: { ownerUser: { include: { kycProfile: true } } },
          }),
        ]);
        if (agent?.status !== "ACTIVE") throw new BadRequestException("Cash Agent is unavailable");
        if (agent.countryCode !== input.countryCode || agent.environment !== input.environment)
          throw new BadRequestException("Cash Agent context does not match withdrawal");
        if (
          wallet?.status !== "ACTIVE" ||
          wallet.currencyCode !== input.currencyCode ||
          wallet.countryCode !== input.countryCode ||
          wallet.environment !== input.environment
        )
          throw new BadRequestException("Customer wallet is not eligible for withdrawal");
        const kyc = wallet.ownerUser?.kycProfile;
        if (kyc?.status !== "APPROVED" || (kyc.expiresAt !== null && kyc.expiresAt <= new Date()))
          throw new BadRequestException("Customer KYC approval is required");
        const balances = await database.ledgerEntry.groupBy({
          by: ["direction"],
          where: { accountId: wallet.ledgerAccountId, status: "POSTED" },
          _sum: ledgerBalanceSum,
        });
        const feeRule = await this.resolveActiveFeeRule(
          database,
          "WITHDRAWAL",
          input.countryCode,
          input.currencyCode,
          input.environment,
        );
        const limitRule = await this.resolveActiveLimitRule(
          database,
          "WITHDRAWAL",
          input.countryCode,
          input.currencyCode,
          input.environment,
          BigInt(input.amount),
        );
        const fee = calculateCashFee(BigInt(input.amount), feeRule);
        if (!hasSufficientExactLedgerBalance(balances, fee.totalCustomerDebit))
          throw new BadRequestException("Insufficient customer balance including fees");
        const token = `wdr_${randomBytes(32).toString("base64url")}`;
        const authorization = await database.cashWithdrawalAuthorization.create({
          data: {
            cashAgentId: agent.id,
            customerWalletId: wallet.id,
            customerUserId: userId,
            tokenHash: createHash("sha256").update(token).digest("hex"),
            amount: BigInt(input.amount),
            feeRuleId: feeRule.id,
            feeRuleVersion: feeRule.ruleVersion,
            limitRuleId: limitRule.id,
            limitRuleVersion: limitRule.ruleVersion,
            feeAmount: fee.feeAmount,
            agentCommissionAmount: fee.agentCommissionAmount,
            currencyCode: input.currencyCode,
            countryCode: input.countryCode,
            environment: input.environment,
            expiresAt: new Date(Date.now() + 5 * 60 * 1000),
          },
        });
        await database.cashNetworkAudit.create({
          data: {
            cashAgentId: agent.id,
            actorUserId: userId,
            action: "client.cash_withdrawal_authorize",
            newValue: {
              authorizationId: authorization.id,
              amount: input.amount,
              feeAmount: fee.feeAmount.toString(),
              agentCommissionAmount: fee.agentCommissionAmount.toString(),
              feeRuleId: feeRule.id,
              limitRuleId: limitRule.id,
              expiresAt: authorization.expiresAt.toISOString(),
            },
          },
        });
        await this.notifications.createWithClient(
          database,
          buildCashLifecycleNotification({
            event: "AUTHORIZED",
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
          authorizationToken: token,
          amount: authorization.amount.toString(),
          feeAmount: authorization.feeAmount.toString(),
          totalCustomerDebit: (authorization.amount + authorization.feeAmount).toString(),
          feeRuleId: authorization.feeRuleId,
          feeRuleVersion: authorization.feeRuleVersion,
          limitRuleId: authorization.limitRuleId,
          limitRuleVersion: authorization.limitRuleVersion,
          expiresAt: authorization.expiresAt,
        };
      },
      { isolationLevel: "Serializable" },
    );
  }

  async executeCashWithdrawal(input: ExecuteCashWithdrawalDto, userId: string) {
    const tokenHash = createHash("sha256").update(input.authorizationToken).digest("hex");
    return this.prisma.$transaction(
      (database) => this.executeCashWithdrawalWithClient(database, input, userId, tokenHash),
      { isolationLevel: "Serializable" },
    );
  }

  private async executeCashWithdrawalWithClient(
    database: Prisma.TransactionClient,
    input: ExecuteCashWithdrawalDto,
    userId: string,
    tokenHash: string,
    storageKey = input.idempotencyKey,
  ) {
    const authorization = await database.cashWithdrawalAuthorization.findUnique({
      where: { tokenHash },
      include: {
        withdrawal: true,
        cashAgent: true,
        customerWallet: true,
        feeRule: true,
        limitRule: true,
      },
    });
    if (authorization === null) throw new BadRequestException("Invalid withdrawal authorization");
    if (
      authorization.cashAgent.ownerUserId !== userId ||
      authorization.cashAgent.status !== "ACTIVE"
    )
      throw new BadRequestException("Withdrawal authorization does not belong to this Agent");
    if (authorization.withdrawal !== null) {
      const expected = createHash("sha256")
        .update(JSON.stringify([authorization.id, input.description]))
        .digest("hex");
      assertCashReplay(authorization.withdrawal, userId, expected);
      return this.serializeWithdrawal(authorization.withdrawal);
    }
    // Historical and namespaced keys bind the authorization as well as the
    // description, even when a caller supplies another still-active token.
    const expectedHash = createHash("sha256")
      .update(JSON.stringify([authorization.id, input.description]))
      .digest("hex");
    for (const candidateKey of [
      input.idempotencyKey,
      this.cashStorageKey(userId, "withdrawal", input.idempotencyKey),
    ]) {
      const saved = await database.cashWithdrawal.findUnique({
        where: {
          environment_idempotencyKey: {
            environment: authorization.environment,
            idempotencyKey: candidateKey,
          },
        },
      });
      if (saved === null) continue;
      if (saved.initiatedByUserId !== userId && storageKey !== input.idempotencyKey) continue;
      assertCashReplay(saved, userId, expectedHash);
      return this.serializeWithdrawal(saved);
    }
    if (authorization.status !== "ACTIVE" || authorization.expiresAt <= new Date())
      throw new BadRequestException("Withdrawal authorization is no longer valid");
    const [float, register] = await Promise.all([
      database.cashAgentFloatAccount.findUnique({
        where: {
          cashAgentId_currencyCode: {
            cashAgentId: authorization.cashAgentId,
            currencyCode: authorization.currencyCode,
          },
        },
      }),
      database.cashAgentCashRegister.findFirst({
        where: {
          cashAgentId: authorization.cashAgentId,
          currencyCode: authorization.currencyCode,
          status: "OPEN",
        },
      }),
    ]);
    if (float?.status !== "ACTIVE") throw new BadRequestException("Agent float is unavailable");
    if (register === null || register.theoreticalAmount < authorization.amount)
      throw new BadRequestException("Insufficient Agent cash position");
    const walletBalances = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: authorization.customerWallet.ledgerAccountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    if (
      !hasSufficientExactLedgerBalance(
        walletBalances,
        authorization.amount + authorization.feeAmount,
      )
    )
      throw new BadRequestException("Insufficient customer balance");
    if (authorization.feeRule === null || authorization.feeRuleVersion === null)
      throw new BadRequestException("Withdrawal authorization has no fee snapshot");
    if (authorization.limitRule === null || authorization.limitRuleVersion === null)
      throw new BadRequestException("Withdrawal authorization has no limit snapshot");
    await consumeCashDailyLimit(
      database,
      authorization.limitRule,
      authorization.customerWalletId,
      authorization.amount,
    );
    const consumed = await database.cashWithdrawalAuthorization.updateMany({
      where: { id: authorization.id, status: "ACTIVE", expiresAt: { gt: new Date() } },
      data: { status: "CONSUMED", consumedAt: new Date() },
    });
    if (consumed.count !== 1)
      throw new ConflictException("Withdrawal authorization was already consumed");
    const requestHash = createHash("sha256")
      .update(JSON.stringify([authorization.id, input.description]))
      .digest("hex");
    const withdrawal = await database.cashWithdrawal.create({
      data: {
        publicReference: `wdr_${randomUUID().replaceAll("-", "")}`,
        authorizationId: authorization.id,
        cashAgentId: authorization.cashAgentId,
        cashRegisterId: register.id,
        customerWalletId: authorization.customerWalletId,
        initiatedByUserId: userId,
        status: "PROCESSING",
        amount: authorization.amount,
        feeRuleId: authorization.feeRuleId,
        feeRuleVersion: authorization.feeRuleVersion,
        limitRuleId: authorization.limitRuleId,
        limitRuleVersion: authorization.limitRuleVersion,
        feeAmount: authorization.feeAmount,
        agentCommissionAmount: authorization.agentCommissionAmount,
        currencyCode: authorization.currencyCode,
        countryCode: authorization.countryCode,
        environment: authorization.environment,
        idempotencyKey: storageKey,
        requestHash,
        description: input.description,
      },
    });
    const ledgerTransaction = await this.ledger.postTransactionWithClient(
      database,
      {
        journalCode: "GENERAL",
        type: "AGENT_CASH_WITHDRAWAL",
        businessReference: withdrawal.publicReference,
        idempotencyKey: `cash-withdrawal:${storageKey}`,
        currencyCode: authorization.currencyCode,
        countryCode: authorization.countryCode,
        environment: authorization.environment,
        description: input.description,
        correlationId: withdrawal.id,
        source: "cash-agent-service",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: authorization.customerWallet.ledgerAccountId,
            direction: "DEBIT",
            amount: (authorization.amount + authorization.feeAmount).toString(),
            label: input.description,
          },
          {
            accountId: float.ledgerAccountId,
            direction: "CREDIT",
            amount: authorization.amount.toString(),
            label: input.description,
          },
          ...(authorization.feeAmount === 0n
            ? []
            : [
                {
                  accountId: authorization.feeRule.feeRevenueLedgerAccountId,
                  direction: "CREDIT" as const,
                  amount: authorization.feeAmount.toString(),
                  label: "Frais retrait Agent",
                },
              ]),
          ...(authorization.agentCommissionAmount === 0n
            ? []
            : [
                {
                  accountId: authorization.feeRule.commissionExpenseAccountId,
                  direction: "DEBIT" as const,
                  amount: authorization.agentCommissionAmount.toString(),
                  label: "Charge commission Agent",
                },
                {
                  accountId: float.ledgerAccountId,
                  direction: "CREDIT" as const,
                  amount: authorization.agentCommissionAmount.toString(),
                  label: "Commission Agent",
                },
              ]),
        ],
      },
      userId,
    );
    if (!isPostedLedgerResult(ledgerTransaction))
      throw new ConflictException("Ledger transaction could not be reloaded");
    await database.cashAgentCashRegister.update({
      where: { id: register.id },
      data: {
        theoreticalAmount: { decrement: authorization.amount },
        version: { increment: 1 },
      },
    });
    const completed = await database.cashWithdrawal.update({
      where: { id: withdrawal.id },
      data: {
        status: "COMPLETED",
        ledgerTransactionId: ledgerTransaction.id,
        completedAt: new Date(),
      },
    });
    await database.cashNetworkAudit.create({
      data: {
        cashAgentId: authorization.cashAgentId,
        actorUserId: userId,
        action: "agent.cash_withdrawal.complete",
        newValue: {
          withdrawalId: completed.id,
          amount: authorization.amount.toString(),
          feeAmount: authorization.feeAmount.toString(),
          agentCommissionAmount: authorization.agentCommissionAmount.toString(),
          feeRuleId: authorization.feeRuleId,
          ledgerTransactionId: ledgerTransaction.id,
        },
      },
    });
    const receipt = await database.cashReceipt.create({
      data: {
        publicReference: `rcp_${randomUUID().replaceAll("-", "")}`,
        verificationCode: randomBytes(32).toString("base64url"),
        operationType: "WITHDRAWAL",
        cashAgentId: authorization.cashAgentId,
        customerUserId: authorization.customerUserId,
        cashWithdrawalId: completed.id,
        amount: completed.amount,
        feeAmount: completed.feeAmount,
        agentCommissionAmount: completed.agentCommissionAmount,
        customerAmount: completed.amount + completed.feeAmount,
        currencyCode: completed.currencyCode,
        countryCode: completed.countryCode,
        environment: completed.environment,
      },
    });
    await database.cashNetworkAudit.create({
      data: {
        cashAgentId: authorization.cashAgentId,
        actorUserId: userId,
        action: "agent.cash_receipt.issue",
        newValue: {
          receiptId: receipt.id,
          receiptReference: receipt.publicReference,
          operationType: receipt.operationType,
          operationId: completed.id,
        },
      },
    });
    await this.notifications.createWithClient(
      database,
      buildCashOperationNotification({
        operationType: "WITHDRAWAL",
        operationId: completed.id,
        operationReference: completed.publicReference,
        receiptReference: receipt.publicReference,
        recipientUserId: authorization.customerUserId,
        amount: completed.amount,
        feeAmount: completed.feeAmount,
        customerAmount: completed.amount + completed.feeAmount,
        currencyCode: completed.currencyCode,
        countryCode: completed.countryCode,
        environment: completed.environment,
      }),
      userId,
    );
    return this.serializeWithdrawal(completed);
  }

  private serializeWithdrawal<
    T extends { amount: bigint; feeAmount: bigint; agentCommissionAmount: bigint },
  >(withdrawal: T) {
    return {
      ...withdrawal,
      amount: withdrawal.amount.toString(),
      feeAmount: withdrawal.feeAmount.toString(),
      agentCommissionAmount: withdrawal.agentCommissionAmount.toString(),
      cashReleaseAuthorized: true,
    };
  }
}
