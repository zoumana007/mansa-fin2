import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { RequestExpiryPolicyService } from "./request-expiry-policy.service.js";
import { PrismaService } from "../database/prisma.service.js";
import {
  executeFinancialIdempotency,
  requireIdempotencyKey,
} from "../database/financial-idempotency.js";
import {
  isSerializationConflict,
  withSerializationRetry,
} from "../database/serialization-retry.js";
import type { Prisma } from "../generated/prisma/client.js";
import { NotificationService } from "../notification/notification.service.js";
import { notificationChannels } from "../notification/dto/notification.dto.js";
import { PaymentService } from "../payment/payment.service.js";
import { PaymentConversationService } from "../payment-conversation/payment-conversation.service.js";
import {
  exactLedgerBalance,
  hasSufficientExactLedgerBalance,
  ledgerBalanceSum,
  wholeLedgerBalance,
} from "../ledger/ledger-balance.js";
import { maskFamilyName } from "../profile/profile-policy.js";
import type {
  AcceptClientPaymentRequestDto,
  QuoteClientPaymentRequestDto,
  CreateClientPaymentRequestDto,
  CreateClientBeneficiaryDto,
  CreateBeneficiaryReportDto,
  UpdateBeneficiaryReportDto,
  CreateExpenseShareDto,
  CreateExpenseGroupDto,
  BindMansaTransferPricingLedgerDto,
  CreateMansaTransferDto,
  ReconcileMansaTransferDto,
  CreateScheduledTransferDto,
  QuoteMansaTransferDto,
  UpdateClientBeneficiaryDto,
} from "./dto/transfer.dto.js";
import { isKycEligible } from "./transfer-policy.js";
import { decideP2pLimit, type P2pLimitDecision } from "./p2p-limit-policy.js";
import { assertConfirmedTransferTotal } from "./transfer-confirmed-total.js";
import { nextScheduledOccurrence } from "./scheduled-recurrence.js";
import {
  acceptedRequestPaymentSelect,
  issueRequestTransferReceipt,
  paymentRequestConfirmation,
  paymentRequestReceipt,
} from "./payment-request-confirmation.js";
import {
  isTransferReceiptVerificationCode,
  serializePublicTransferReceipt,
  serializeTransferReceipt,
} from "./transfer-receipt.js";
import {
  buildTransferCancellationNotification,
  buildCompletedTransferNotification,
  buildTransferReviewNotification,
} from "./transfer-notification.js";

function requestHash(
  input: Omit<CreateMansaTransferDto, "message"> & { message?: string | undefined },
  reviewedTransferId?: string,
): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.senderWalletId,
        input.recipientHandle.toLowerCase(),
        input.amount,
        input.currencyCode,
        input.countryCode,
        input.environment,
        input.message,
        reviewedTransferId,
        ...(input.expectedTotalDebit === undefined ? [] : [input.expectedTotalDebit]),
      ]),
    )
    .digest("hex");
}

function clientPaymentRequestHash(input: CreateClientPaymentRequestDto): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.recipientHandle?.toLowerCase(),
        input.amount,
        input.currencyCode,
        input.countryCode,
        input.environment,
        input.expiresAt,
        input.reason,
        input.reference,
        input.maxUses ?? 1,
      ]),
    )
    .digest("hex");
}

type P2pLimitWindow = "DAILY" | "WEEKLY" | "MONTHLY";

function p2pWindowStart(windowType: P2pLimitWindow, now: Date): Date {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  if (windowType === "MONTHLY") return new Date(Date.UTC(year, month, 1));
  if (windowType === "DAILY") return new Date(Date.UTC(year, month, day));
  const weekday = now.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  return new Date(Date.UTC(year, month, day + mondayOffset));
}

function scheduledTransferHash(input: CreateScheduledTransferDto): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.senderWalletId,
        input.recipientHandle.toLowerCase(),
        input.amount,
        input.currencyCode,
        input.countryCode,
        input.environment,
        input.message,
        input.frequency,
        input.firstExecutionAt,
        input.intervalDays,
        input.endsAt,
        input.maxOccurrences,
      ]),
    )
    .digest("hex");
}

const scheduledRunIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function scheduledDebitKey(scheduleId: string, occurrence: Date): string {
  return `scheduled:${scheduleId}:${occurrence.toISOString()}`;
}

function uniqueError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function serializationError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
}

const transferReceiptLinkSelect = { id: true, publicReference: true, status: true } as const;
// Pre-policy shares did not persist a deadline. Keep their original window only.
const legacyExpenseCollectionWindowMs = 30 * 86_400_000;
interface TransferReceiptLink {
  id: string;
  publicReference: string;
  status: string;
}

@Injectable()
export class TransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentService,
    private readonly notifications?: NotificationService,
    private readonly conversations?: PaymentConversationService,
    private readonly expiryPolicy?: RequestExpiryPolicyService,
  ) {}

  async readScheduledRetryPolicy(database: Prisma.TransactionClient = this.prisma) {
    const policy = await database.scheduledTransferRetryPolicy.findUnique({
      where: { id: "default" },
      select: { delayMinutes: true, maxRetries: true, version: true, updatedAt: true },
    });
    if (policy === null)
      throw new ServiceUnavailableException("Scheduled retry policy unavailable");
    return policy;
  }

  async updateScheduledRetryPolicy(
    input: { delayMinutes: number; maxRetries: number; version: number; reason: string },
    actorUserId: string,
  ) {
    const { delayMinutes, maxRetries, version } = input;
    const reason = input.reason.trim();
    if (
      !Number.isInteger(delayMinutes) ||
      delayMinutes < 1 ||
      delayMinutes > 1440 ||
      !Number.isInteger(maxRetries) ||
      maxRetries < 0 ||
      maxRetries > 20 ||
      reason.length < 5 ||
      reason.length > 500
    )
      throw new BadRequestException("Invalid scheduled retry policy");
    return this.prisma.$transaction(async (database) => {
      const previous = await this.readScheduledRetryPolicy(database);
      if (previous.version !== version) throw new ConflictException("The retry policy changed");
      const [updated] = await database.scheduledTransferRetryPolicy.updateManyAndReturn({
        where: { id: "default", version },
        data: { delayMinutes, maxRetries, version: { increment: 1 } },
        select: { delayMinutes: true, maxRetries: true, version: true, updatedAt: true },
      });
      if (updated === undefined) throw new ConflictException("The retry policy changed");
      await database.accessAudit.create({
        data: {
          actorUserId,
          action: "transfer.scheduled-retry.update",
          targetType: "scheduled_transfer_retry_policy",
          targetId: "default",
          reason,
          previousValue: {
            delayMinutes: previous.delayMinutes,
            maxRetries: previous.maxRetries,
            version,
          },
          newValue: { delayMinutes, maxRetries, version: updated.version },
        },
      });
      return updated;
    });
  }

  readRequestExpiryPolicy() {
    if (this.expiryPolicy === undefined)
      throw new ConflictException("Request expiry policy unavailable");
    return this.expiryPolicy.read();
  }

  updateRequestExpiryPolicy(
    input: Parameters<RequestExpiryPolicyService["update"]>[0],
    actorUserId: string,
  ) {
    if (this.expiryPolicy === undefined)
      throw new ConflictException("Request expiry policy unavailable");
    return this.expiryPolicy.update(input, actorUserId);
  }

  async bindInternalTransferPricingLedger(
    input: BindMansaTransferPricingLedgerDto,
    userId: string,
  ) {
    const context = await this.prisma.payOperatingContext.findUnique({
      where: { id: input.operatingContextId },
      select: {
        id: true,
        countryCode: true,
        currencyCode: true,
        environment: true,
        allowedPaymentMethods: true,
      },
    });
    if (context === null)
      throw new NotFoundException("Internal transfer pricing context not found");
    if (!context.allowedPaymentMethods.includes("MANSA_INTERNAL_TRANSFER"))
      throw new NotFoundException("Internal transfer pricing context not found");
    const accountIds = [
      input.feeRevenueLedgerAccountId,
      input.taxLedgerAccountId,
      input.commissionLedgerAccountId,
    ].filter((id): id is string => id !== undefined);
    if (new Set(accountIds).size !== accountIds.length)
      throw new BadRequestException("Pricing ledger accounts must be distinct");
    const accounts = await this.prisma.ledgerAccount.findMany({
      where: { id: { in: accountIds } },
      select: {
        id: true,
        ownerType: true,
        type: true,
        status: true,
        countryCode: true,
        currencyCode: true,
        environment: true,
      },
    });
    const account = accounts.find((item) => item.id === input.feeRevenueLedgerAccountId);
    if (account === undefined)
      throw new BadRequestException(
        "Fee revenue ledger account does not match the pricing context",
      );
    if (
      account.ownerType !== "MANSA" ||
      (account.type !== "FEE" && account.type !== "REVENUE") ||
      account.status !== "ACTIVE" ||
      account.countryCode !== context.countryCode ||
      account.currencyCode !== context.currencyCode ||
      account.environment !== context.environment
    )
      throw new BadRequestException(
        "Fee revenue ledger account does not match the pricing context",
      );
    const validateOptionalAccount = (id: string | undefined, expectedType: "TAX" | "LIABILITY") => {
      if (id === undefined) return;
      const optionalAccount = accounts.find((item) => item.id === id);
      if (optionalAccount === undefined)
        throw new BadRequestException("Pricing ledger account does not match the pricing context");
      if (
        optionalAccount.ownerType !== "MANSA" ||
        optionalAccount.type !== expectedType ||
        optionalAccount.status !== "ACTIVE" ||
        optionalAccount.countryCode !== context.countryCode ||
        optionalAccount.currencyCode !== context.currencyCode ||
        optionalAccount.environment !== context.environment
      )
        throw new BadRequestException("Pricing ledger account does not match the pricing context");
    };
    validateOptionalAccount(input.taxLedgerAccountId, "TAX");
    validateOptionalAccount(input.commissionLedgerAccountId, "LIABILITY");
    return this.prisma.mansaTransferPricingLedgerBinding.upsert({
      where: { operatingContextId: context.id },
      create: {
        operatingContextId: context.id,
        feeRevenueLedgerAccountId: account.id,
        taxLedgerAccountId: input.taxLedgerAccountId ?? null,
        commissionLedgerAccountId: input.commissionLedgerAccountId ?? null,
        createdByUserId: userId,
      },
      update: {
        feeRevenueLedgerAccountId: account.id,
        taxLedgerAccountId: input.taxLedgerAccountId ?? null,
        commissionLedgerAccountId: input.commissionLedgerAccountId ?? null,
        createdByUserId: userId,
      },
    });
  }

  private async resolveInternalTransferPricing(
    database: PrismaService | Prisma.TransactionClient,
    input: Pick<CreateMansaTransferDto, "amount" | "currencyCode" | "countryCode" | "environment">,
  ) {
    const now = new Date();
    const contexts = await database.payOperatingContext.findMany({
      where: {
        countryCode: input.countryCode,
        currencyCode: input.currencyCode,
        environment: input.environment,
        status: "ACTIVE",
        allowedPaymentMethods: { has: "MANSA_INTERNAL_TRANSFER" },
      },
      include: {
        methodCapabilities: { where: { method: "MANSA_INTERNAL_TRANSFER" } },
        pricingRules: {
          where: {
            method: "MANSA_INTERNAL_TRANSFER",
            status: "ACTIVE",
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          },
        },
        transferPricingLedgerBinding: true,
      },
      take: 2,
    });
    if (contexts.length !== 1 || contexts[0] === undefined)
      throw new ConflictException("Internal transfer pricing is not transactionally available");
    const context = contexts[0];
    const capability = context.methodCapabilities[0];
    const rule = context.pricingRules[0];
    const binding = context.transferPricingLedgerBinding;
    if (
      context.methodCapabilities.length !== 1 ||
      capability === undefined ||
      !capability.enabled ||
      !capability.countryReady ||
      !capability.legalReady ||
      !capability.complianceReady ||
      !capability.riskReady ||
      !capability.pricingReady ||
      !capability.providerReady ||
      context.pricingRules.length !== 1 ||
      rule === undefined ||
      binding === null
    )
      throw new ConflictException("Internal transfer pricing is not transactionally available");
    const amount = BigInt(input.amount);
    let feeAmount = rule.fixedFeeAmount + (amount * BigInt(rule.variableFeeBps)) / 10_000n;
    if (rule.minimumFeeAmount !== null && feeAmount < rule.minimumFeeAmount)
      feeAmount = rule.minimumFeeAmount;
    if (rule.maximumFeeAmount !== null && feeAmount > rule.maximumFeeAmount)
      feeAmount = rule.maximumFeeAmount;
    const taxAmount = (feeAmount * BigInt(rule.taxBps)) / 10_000n;
    const commissionAmount =
      (feeAmount *
        BigInt(rule.mansaCommissionBps + rule.merchantCommissionBps + rule.partnerCommissionBps)) /
      10_000n;
    if (
      commissionAmount > feeAmount ||
      (taxAmount > 0n && binding.taxLedgerAccountId === null) ||
      (commissionAmount > 0n && binding.commissionLedgerAccountId === null)
    )
      throw new ConflictException("Internal transfer pricing ledger configuration is incomplete");
    return {
      feeAmount,
      taxAmount,
      commissionAmount,
      totalFeeAmount: feeAmount + taxAmount,
      feeRevenueLedgerAccountId: binding.feeRevenueLedgerAccountId,
      taxLedgerAccountId: binding.taxLedgerAccountId,
      commissionLedgerAccountId: binding.commissionLedgerAccountId,
      ruleId: rule.id,
      ruleVersion: rule.version,
    };
  }

  private async resolveP2pLimitDecision(
    database: PrismaService | Prisma.TransactionClient,
    input: {
      amount: bigint;
      countryCode: string;
      currencyCode: string;
      environment: string;
      kycLevel: string;
      walletId?: string;
    },
  ): Promise<{ decision: P2pLimitDecision; ruleId: string | null; ruleVersion: number | null }> {
    const now = new Date();
    const rules = await database.p2pLimitRule.findMany({
      where: {
        countryCode: input.countryCode,
        currencyCode: input.currencyCode,
        environment: input.environment,
        status: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      orderBy: { version: "desc" },
      take: 2,
    });
    if (rules.length !== 1 || rules[0] === undefined)
      return { decision: "UNDER_REVIEW", ruleId: null, ruleVersion: null };
    const rule = rules[0];
    const decision = decideP2pLimit({ amount: input.amount, kycLevel: input.kycLevel, rule });
    if (decision !== "ALLOW" || input.walletId === undefined)
      return { decision, ruleId: rule.id, ruleVersion: rule.version };
    const limits: { windowType: P2pLimitWindow; limit: bigint | null }[] = [
      { windowType: "DAILY", limit: rule.dailyAmountLimit },
      { windowType: "WEEKLY", limit: rule.weeklyAmountLimit },
      { windowType: "MONTHLY", limit: rule.monthlyAmountLimit },
    ];
    const activeLimits = limits.filter(
      (item): item is { windowType: P2pLimitWindow; limit: bigint } => item.limit !== null,
    );
    if (activeLimits.length === 0) return { decision, ruleId: rule.id, ruleVersion: rule.version };
    const counters = await database.p2pLimitCounter.findMany({
      where: {
        walletId: input.walletId,
        countryCode: input.countryCode,
        currencyCode: input.currencyCode,
        environment: input.environment,
        OR: activeLimits.map((item) => ({
          windowType: item.windowType,
          windowStart: p2pWindowStart(item.windowType, now),
        })),
      },
      select: { windowType: true, consumedAmount: true },
    });
    const exceedsWindowLimit = activeLimits.some((item) => {
      const consumed =
        counters.find((counter) => counter.windowType === item.windowType)?.consumedAmount ?? 0n;
      return consumed + input.amount > item.limit;
    });
    return {
      decision: exceedsWindowLimit ? "REJECT" : decision,
      ruleId: rule.id,
      ruleVersion: rule.version,
    };
  }

  private async consumeP2pLimits(
    database: Prisma.TransactionClient,
    input: {
      amount: bigint;
      walletId: string;
      countryCode: string;
      currencyCode: string;
      environment: string;
      ruleId: string;
    },
  ) {
    const now = new Date();
    const rule = await database.p2pLimitRule.findUnique({
      where: { id: input.ruleId },
      select: { dailyAmountLimit: true, weeklyAmountLimit: true, monthlyAmountLimit: true },
    });
    if (rule === null) throw new ConflictException("Applicable P2P limit rule is unavailable");
    const limits: { windowType: P2pLimitWindow; limit: bigint | null }[] = [
      { windowType: "DAILY", limit: rule.dailyAmountLimit },
      { windowType: "WEEKLY", limit: rule.weeklyAmountLimit },
      { windowType: "MONTHLY", limit: rule.monthlyAmountLimit },
    ];
    for (const item of limits) {
      if (item.limit === null) continue;
      const windowStart = p2pWindowStart(item.windowType, now);
      const counter = await database.p2pLimitCounter.findUnique({
        where: {
          walletId_countryCode_currencyCode_environment_windowType_windowStart: {
            walletId: input.walletId,
            countryCode: input.countryCode,
            currencyCode: input.currencyCode,
            environment: input.environment,
            windowType: item.windowType,
            windowStart,
          },
        },
        select: { consumedAmount: true },
      });
      if ((counter?.consumedAmount ?? 0n) + input.amount > item.limit)
        throw new BadRequestException("Transfer exceeds the applicable P2P limits");
      await database.p2pLimitCounter.upsert({
        where: {
          walletId_countryCode_currencyCode_environment_windowType_windowStart: {
            walletId: input.walletId,
            countryCode: input.countryCode,
            currencyCode: input.currencyCode,
            environment: input.environment,
            windowType: item.windowType,
            windowStart,
          },
        },
        create: {
          walletId: input.walletId,
          countryCode: input.countryCode,
          currencyCode: input.currencyCode,
          environment: input.environment,
          windowType: item.windowType,
          windowStart,
          consumedAmount: input.amount,
          consumedCount: 1,
        },
        update: { consumedAmount: { increment: input.amount }, consumedCount: { increment: 1 } },
      });
    }
  }

  async quoteMansa(input: QuoteMansaTransferDto, userId: string) {
    const normalizedHandle = input.recipientHandle.toLowerCase();
    const [senderKyc, senderWallet] = await Promise.all([
      this.prisma.kycProfile.findUnique({ where: { userId } }),
      this.prisma.wallet.findFirst({
        where: { id: input.senderWalletId, ownerUserId: userId },
        select: {
          id: true,
          publicReference: true,
          currencyCode: true,
          countryCode: true,
          environment: true,
          status: true,
          ledgerAccountId: true,
        },
      }),
    ]);
    if (!isKycEligible(senderKyc?.status, senderKyc?.expiresAt))
      throw new ForbiddenException("Sender KYC approval is required");
    if (senderWallet === null) throw new NotFoundException("Sender wallet not found");
    if (senderWallet.status !== "ACTIVE")
      throw new BadRequestException("Sender wallet is not active");

    const [recipient, balances] = await Promise.all([
      this.prisma.userProfile.findFirst({
        where: { OR: [{ username: normalizedHandle }, { mansaIdentifier: normalizedHandle }] },
        include: {
          user: {
            select: {
              kycProfile: { select: { status: true, level: true, expiresAt: true } },
              wallets: {
                where: {
                  currencyCode: senderWallet.currencyCode,
                  countryCode: senderWallet.countryCode,
                  environment: senderWallet.environment,
                  status: { in: ["ACTIVE", "LIMITED"] },
                },
                select: { id: true },
                take: 2,
              },
            },
          },
        },
      }),
      this.prisma.ledgerEntry.groupBy({
        by: ["direction"],
        where: { accountId: senderWallet.ledgerAccountId, status: "POSTED" },
        _sum: ledgerBalanceSum,
      }),
    ]);
    if (recipient === null || recipient.userId === userId)
      throw new NotFoundException("Recipient not found");
    if (!isKycEligible(recipient.user.kycProfile?.status, recipient.user.kycProfile?.expiresAt))
      throw new BadRequestException("Recipient KYC approval is required");
    if (recipient.user.wallets.length !== 1)
      throw new BadRequestException("A unique compatible recipient wallet is required");

    const availableBalance = wholeLedgerBalance(balances);
    const amount = BigInt(input.amount);
    const pricing = await this.resolveInternalTransferPricing(this.prisma, {
      amount: input.amount,
      currencyCode: senderWallet.currencyCode,
      countryCode: senderWallet.countryCode,
      environment: senderWallet.environment,
    });
    const p2pLimit = await this.resolveP2pLimitDecision(this.prisma, {
      amount,
      countryCode: senderWallet.countryCode,
      currencyCode: senderWallet.currencyCode,
      environment: senderWallet.environment,
      kycLevel: senderKyc?.level ?? "LEVEL_0",
      walletId: senderWallet.id,
    });
    const feeAmount = pricing.totalFeeAmount;
    const totalDebit = amount + feeAmount;
    return {
      senderWallet: {
        id: senderWallet.id,
        publicReference: senderWallet.publicReference,
        availableBalance: availableBalance.toString(),
        exactAccountingBalance: exactLedgerBalance(balances),
      },
      recipient: {
        mansaIdentifier: recipient.mansaIdentifier,
        username: recipient.username,
        firstName: recipient.firstName,
        lastNameMasked: maskFamilyName(recipient.lastName),
        verified: true,
        verificationLevel: recipient.user.kycProfile?.level ?? "LEVEL_0",
      },
      amount: amount.toString(),
      feeAmount: feeAmount.toString(),
      taxAmount: pricing.taxAmount.toString(),
      pricingRuleId: pricing.ruleId,
      pricingRuleVersion: pricing.ruleVersion,
      totalDebit: totalDebit.toString(),
      currencyCode: senderWallet.currencyCode,
      countryCode: senderWallet.countryCode,
      environment: senderWallet.environment,
      estimatedCompletion: "IMMEDIATE",
      limitDecision: p2pLimit.decision,
      limitRuleId: p2pLimit.ruleId,
      limitRuleVersion: p2pLimit.ruleVersion,
      canProceed:
        p2pLimit.decision === "ALLOW" && hasSufficientExactLedgerBalance(balances, totalDebit),
    };
  }

  async createMansaIdempotent(input: CreateMansaTransferDto, userId: string, headerKey: unknown) {
    const key = requireIdempotencyKey(headerKey);
    if (key !== input.idempotencyKey)
      throw new ConflictException("Header and body idempotency keys must match");
    try {
      const response = await withSerializationRetry(() =>
        executeFinancialIdempotency(
          this.prisma,
          {
            userId,
            route: "POST /v1/transfers/mansa",
            key,
            // Nest instantiates absent optional DTO fields as undefined.
            request: Object.fromEntries(
              Object.entries(input).filter(([, value]) => value !== undefined),
            ),
          },
          async (database) => {
            const transfer = await this.createMansaWithClient(database, input, userId);
            const body = JSON.parse(
              JSON.stringify(this.serializeTransferResult(transfer)),
            ) as Prisma.JsonValue;
            return { status: 201, body };
          },
          "Serializable",
        ),
      );
      return response.body;
    } catch (error) {
      if (isSerializationConflict(error))
        throw new ConflictException("Transfer was modified concurrently; retry safely");
      throw error;
    }
  }
  async createMansa(input: CreateMansaTransferDto, userId: string) {
    return this.createMansaWithReview(input, userId);
  }

  async reconcileMansaTransfer(input: ReconcileMansaTransferDto, userId: string) {
    const item = await this.findIdempotent(input.environment, userId, input.idempotencyKey);
    if (item === null) return { transfer: null };
    const hash = requestHash(input, input.reviewedTransferId);
    const transfer = this.resolveIdempotent(item, hash, userId);
    return {
      transfer: {
        id: transfer.id,
        publicReference: transfer.publicReference,
        status: transfer.status,
        senderWalletId: transfer.senderWalletId,
        recipientHandle: transfer.recipientHandle,
        amount: transfer.amount,
        currencyCode: transfer.currencyCode,
        message: transfer.message,
        completedAt: transfer.completedAt,
        createdAt: transfer.createdAt,
        receiptId: transfer.receiptId,
        receiptReference: transfer.receiptReference,
      },
    };
  }

  async reconfirmReviewedMansa(
    reviewedTransferId: string,
    input: CreateMansaTransferDto,
    userId: string,
  ) {
    return this.createMansaWithReview(input, userId, reviewedTransferId);
  }

  private async createMansaWithReview(
    input: CreateMansaTransferDto,
    userId: string,
    reviewedTransferId?: string,
  ) {
    const hash = requestHash(input, reviewedTransferId);
    const existing = await this.findIdempotent(input.environment, userId, input.idempotencyKey);
    if (existing !== null) return this.resolveIdempotent(existing, hash, userId);

    try {
      const transfer = await this.prisma.$transaction(
        (database) => this.createMansaWithClient(database, input, userId, reviewedTransferId),
        { isolationLevel: "Serializable" },
      );
      return this.serializeTransferResult(transfer);
    } catch (error) {
      if (serializationError(error))
        throw new ConflictException("Transfer was modified concurrently; retry safely");
      if (!uniqueError(error)) throw error;
      const concurrent = await this.findIdempotent(input.environment, userId, input.idempotencyKey);
      if (concurrent === null) throw error;
      return this.resolveIdempotent(concurrent, hash, userId);
    }
  }
  private async createMansaWithClient(
    database: Prisma.TransactionClient,
    input: CreateMansaTransferDto,
    userId: string,
    reviewedTransferId?: string,
  ) {
    const normalizedHandle = input.recipientHandle.toLowerCase();
    const hash = requestHash(input, reviewedTransferId);
    const existing = await database.transfer.findUnique({
      where: {
        environment_initiatedByUserId_idempotencyKey: {
          environment: input.environment,
          initiatedByUserId: userId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      include: { receipt: { select: transferReceiptLinkSelect } },
    });
    if (existing !== null) {
      if (existing.requestHash !== hash)
        throw new ConflictException("Idempotency key was already used with another request");
      return existing;
    }

    const [senderKyc, senderWallet, recipient] = await Promise.all([
      database.kycProfile.findUnique({ where: { userId } }),
      database.wallet.findFirst({
        where: { id: input.senderWalletId, ownerUserId: userId },
        select: { countryCode: true, currencyCode: true, environment: true, status: true },
      }),
      database.userProfile.findFirst({
        where: {
          OR: [{ username: normalizedHandle }, { mansaIdentifier: normalizedHandle }],
        },
        include: {
          user: {
            select: {
              kycProfile: { select: { status: true, expiresAt: true } },
              wallets: {
                where: {
                  currencyCode: input.currencyCode,
                  countryCode: input.countryCode,
                  environment: input.environment,
                  status: { in: ["ACTIVE", "LIMITED"] },
                },
                select: { id: true },
                take: 2,
              },
            },
          },
        },
      }),
    ]);
    if (!isKycEligible(senderKyc?.status, senderKyc?.expiresAt))
      throw new ForbiddenException("Sender KYC approval is required");
    const reviewedTransfer =
      reviewedTransferId === undefined
        ? null
        : await database.transfer.findFirst({
            where: {
              id: reviewedTransferId,
              initiatedByUserId: userId,
              status: "PENDING_CONFIRMATION",
            },
          });
    if (
      reviewedTransfer !== null &&
      (reviewedTransfer.senderWalletId !== input.senderWalletId ||
        reviewedTransfer.recipientHandle !== normalizedHandle ||
        reviewedTransfer.amount !== BigInt(input.amount) ||
        reviewedTransfer.currencyCode !== input.currencyCode ||
        reviewedTransfer.countryCode !== input.countryCode ||
        reviewedTransfer.environment !== input.environment ||
        reviewedTransfer.message !== (input.message ?? null))
    )
      throw new ConflictException("Reviewed transfer context no longer matches the confirmation");
    if (reviewedTransferId !== undefined && reviewedTransfer === null)
      throw new ConflictException("Reviewed transfer is not awaiting confirmation");
    if (senderWallet === null) throw new NotFoundException("Sender wallet not found");
    if (senderWallet.status !== "ACTIVE")
      throw new BadRequestException("Sender wallet is not active");
    if (
      senderWallet.countryCode !== input.countryCode ||
      senderWallet.currencyCode !== input.currencyCode ||
      senderWallet.environment !== input.environment
    )
      throw new BadRequestException("Sender wallet context does not match the transfer");
    if (recipient === null || recipient.userId === userId)
      throw new NotFoundException("Recipient not found");
    if (!isKycEligible(recipient.user.kycProfile?.status, recipient.user.kycProfile?.expiresAt))
      throw new BadRequestException("Recipient KYC approval is required");
    const [recipientWallet] = recipient.user.wallets;
    if (recipient.user.wallets.length !== 1 || recipientWallet === undefined)
      throw new BadRequestException("A unique compatible recipient wallet is required");
    const p2pLimit = await this.resolveP2pLimitDecision(database, {
      amount: BigInt(input.amount),
      countryCode: input.countryCode,
      currencyCode: input.currencyCode,
      environment: input.environment,
      kycLevel: senderKyc?.level ?? "LEVEL_0",
      walletId: input.senderWalletId,
    });
    if (p2pLimit.decision === "REJECT")
      throw new BadRequestException("Transfer exceeds the applicable P2P limits");
    if (p2pLimit.decision === "UNDER_REVIEW") {
      if (reviewedTransfer !== null)
        throw new ConflictException("Transfer requires a new compliance review");
      const created = await database.transfer.create({
        data: {
          publicReference: `trf_${randomUUID().replaceAll("-", "")}`,
          status: "UNDER_REVIEW",
          senderWalletId: input.senderWalletId,
          recipientUserId: recipient.userId,
          recipientHandle: normalizedHandle,
          amount: BigInt(input.amount),
          currencyCode: input.currencyCode,
          countryCode: input.countryCode,
          environment: input.environment,
          idempotencyKey: input.idempotencyKey,
          requestHash: hash,
          message: input.message ?? null,
          initiatedByUserId: userId,
          failureCode: "P2P_LIMIT_REVIEW",
        },
      });
      await database.transferAudit.create({
        data: {
          transferId: created.id,
          actorUserId: userId,
          action: "transfer.mansa.under_review",
          details: {
            p2pLimitRuleId: p2pLimit.ruleId,
            p2pLimitRuleVersion: p2pLimit.ruleVersion,
          },
        },
      });
      return { ...created, receipt: null };
    }
    if (p2pLimit.ruleId === null)
      throw new ConflictException("Applicable P2P limit rule is unavailable");
    const pricing = await this.resolveInternalTransferPricing(database, input);
    assertConfirmedTransferTotal(
      input.expectedTotalDebit,
      BigInt(input.amount),
      pricing.totalFeeAmount,
    );
    await this.consumeP2pLimits(database, {
      amount: BigInt(input.amount),
      walletId: input.senderWalletId,
      countryCode: input.countryCode,
      currencyCode: input.currencyCode,
      environment: input.environment,
      ruleId: p2pLimit.ruleId,
    });
    const payment = await this.payments.createInternalWithClient(
      database,
      {
        payerWalletId: input.senderWalletId,
        payeeWalletId: recipientWallet.id,
        amount: input.amount,
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
        idempotencyKey: `transfer:${input.idempotencyKey}`,
        description: input.message ?? `Transfert vers ${recipient.mansaIdentifier}`,
        feeAmount: pricing.feeAmount.toString(),
        ...(pricing.feeAmount > 0n
          ? { feeRevenueLedgerAccountId: pricing.feeRevenueLedgerAccountId }
          : {}),
        taxAmount: pricing.taxAmount.toString(),
        ...(pricing.taxAmount === 0n || pricing.taxLedgerAccountId === null
          ? {}
          : { taxLedgerAccountId: pricing.taxLedgerAccountId }),
        commissionAmount: pricing.commissionAmount.toString(),
        ...(pricing.commissionAmount === 0n || pricing.commissionLedgerAccountId === null
          ? {}
          : { commissionLedgerAccountId: pricing.commissionLedgerAccountId }),
      },
      userId,
    );
    const created = await database.transfer.create({
      data: {
        publicReference: `trf_${randomUUID().replaceAll("-", "")}`,
        status: "COMPLETED",
        paymentId: payment.id,
        ...(reviewedTransferId === undefined ? {} : { reviewedTransferId }),
        senderWalletId: input.senderWalletId,
        recipientUserId: recipient.userId,
        recipientHandle: normalizedHandle,
        amount: BigInt(input.amount),
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
        idempotencyKey: input.idempotencyKey,
        requestHash: hash,
        message: input.message ?? null,
        initiatedByUserId: userId,
        completedAt: new Date(),
      },
    });
    if (this.conversations !== undefined)
      await this.conversations.ensureDirectWithClient(database, {
        firstUserId: userId,
        secondUserId: recipient.userId,
        countryCode: input.countryCode,
        environment: input.environment,
      });
    if (reviewedTransfer !== null) {
      const replaced = await database.transfer.updateMany({
        where: { id: reviewedTransfer.id, status: "PENDING_CONFIRMATION" },
        data: { status: "CANCELLED", failureCode: "REPLACED_AFTER_REVIEW" },
      });
      if (replaced.count !== 1)
        throw new ConflictException("Reviewed transfer was modified concurrently");
      await database.transferAudit.create({
        data: {
          transferId: reviewedTransfer.id,
          actorUserId: userId,
          action: "transfer.review.reconfirmed",
          details: { replacementTransferId: created.id },
        },
      });
    }
    const receipt = await database.transferReceipt.create({
      data: {
        publicReference: `trr_${randomUUID().replaceAll("-", "")}`,
        verificationCode: randomBytes(32).toString("base64url"),
        transferId: created.id,
        senderUserId: userId,
        recipientUserId: recipient.userId,
        amount: created.amount,
        feeAmount: pricing.feeAmount,
        taxAmount: pricing.taxAmount,
        totalAmount: created.amount + pricing.feeAmount + pricing.taxAmount,
        currencyCode: created.currencyCode,
        countryCode: created.countryCode,
        environment: created.environment,
      },
    });
    if (this.notifications !== undefined) {
      await this.notifications.createWithClient(
        database,
        buildCompletedTransferNotification({
          audience: "SENDER",
          recipientUserId: userId,
          transferId: created.id,
          transferReference: created.publicReference,
          receiptReference: receipt.publicReference,
          amount: created.amount,
          currencyCode: created.currencyCode,
          countryCode: created.countryCode,
          environment: created.environment,
        }),
        userId,
      );
      await this.notifications.createWithClient(
        database,
        buildCompletedTransferNotification({
          audience: "RECIPIENT",
          recipientUserId: recipient.userId,
          transferId: created.id,
          transferReference: created.publicReference,
          receiptReference: receipt.publicReference,
          amount: created.amount,
          currencyCode: created.currencyCode,
          countryCode: created.countryCode,
          environment: created.environment,
        }),
        userId,
      );
    }
    await database.transferAudit.create({
      data: {
        transferId: created.id,
        actorUserId: userId,
        action: "transfer.mansa.complete",
        details: {
          paymentId: payment.id,
          recipientUserId: recipient.userId,
          pricingRuleId: pricing.ruleId,
          pricingRuleVersion: pricing.ruleVersion,
          receiptReference: receipt.publicReference,
        },
      },
    });
    return {
      ...created,
      receipt: {
        id: receipt.id,
        publicReference: receipt.publicReference,
        status: receipt.status,
      },
    };
  }
  async decideReview(
    id: string,
    input: { decision: "APPROVE" | "REJECT"; reason: string },
    userId: string,
  ) {
    return this.prisma.$transaction(async (database) => {
      const status = input.decision === "APPROVE" ? "PENDING_CONFIRMATION" : "REJECTED";
      const changed = await database.transfer.updateMany({
        where: { id, status: "UNDER_REVIEW" },
        data: { status, failureCode: input.decision === "REJECT" ? "COMPLIANCE_REJECTED" : null },
      });
      if (changed.count !== 1) throw new ConflictException("Transfer review is not allowed");
      await database.transferAudit.create({
        data: {
          transferId: id,
          actorUserId: userId,
          action: `transfer.review.${input.decision.toLowerCase()}`,
          details: { reason: input.reason.trim() },
        },
      });
      const transfer = await database.transfer.findUnique({ where: { id } });
      if (transfer === null) throw new NotFoundException("Transfer not found");
      if (this.notifications !== undefined) {
        await this.notifications.createWithClient(
          database,
          buildTransferReviewNotification({
            recipientUserId: transfer.initiatedByUserId,
            transferId: transfer.id,
            transferReference: transfer.publicReference,
            decision: input.decision,
            countryCode: transfer.countryCode,
            environment: transfer.environment,
          }),
          userId,
        );
      }
      return this.serialize(transfer);
    });
  }

  async cancelSelf(id: string, userId: string) {
    return this.prisma.$transaction(async (database) => {
      const changed = await database.transfer.updateMany({
        where: {
          id,
          initiatedByUserId: userId,
          status: { in: ["UNDER_REVIEW", "PENDING_CONFIRMATION"] },
        },
        data: { status: "CANCELLED", failureCode: "CANCELLED_BY_USER" },
      });
      if (changed.count !== 1) throw new ConflictException("Transfer cannot be cancelled");
      const transfer = await database.transfer.findFirst({
        where: { id, initiatedByUserId: userId },
      });
      if (transfer === null) throw new NotFoundException("Transfer not found");
      await database.transferAudit.create({
        data: {
          transferId: transfer.id,
          actorUserId: userId,
          action: "transfer.mansa.cancel",
          details: { previousStatus: "PENDING_OR_REVIEW" },
        },
      });
      if (this.notifications !== undefined) {
        await this.notifications.createWithClient(
          database,
          buildTransferCancellationNotification({
            recipientUserId: userId,
            transferId: transfer.id,
            transferReference: transfer.publicReference,
            countryCode: transfer.countryCode,
            environment: transfer.environment,
          }),
          userId,
        );
      }
      return this.serialize(transfer);
    });
  }

  async createScheduled(input: CreateScheduledTransferDto, userId: string) {
    const requestHash = scheduledTransferHash(input);
    const findExisting = async () => {
      const item = await this.prisma.scheduledTransfer.findUnique({
        where: {
          environment_ownerUserId_idempotencyKey: {
            environment: input.environment,
            ownerUserId: userId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (item === null) return null;
      if (item.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another request");
      return this.serializeScheduled(item);
    };
    const existing = await findExisting();
    if (existing !== null) return existing;
    const firstExecutionAt = new Date(input.firstExecutionAt);
    const endsAt = input.endsAt === undefined ? null : new Date(input.endsAt);
    if (firstExecutionAt <= new Date())
      throw new BadRequestException("First execution must be in the future");
    if (endsAt !== null && endsAt <= firstExecutionAt)
      throw new BadRequestException("End date must follow first execution");
    if (input.frequency === "CUSTOM_DAYS" && input.intervalDays === undefined)
      throw new BadRequestException("A custom interval is required");
    if (input.frequency !== "CUSTOM_DAYS" && input.intervalDays !== undefined)
      throw new BadRequestException("A custom interval is only allowed for CUSTOM_DAYS");
    const quote = await this.quoteMansa(input, userId);
    if (!quote.canProceed)
      throw new BadRequestException("Insufficient available balance for scheduled transfer");
    try {
      const item = await this.prisma.$transaction(async (database) => {
        const created = await database.scheduledTransfer.create({
          data: {
            publicReference: `str_${randomUUID().replaceAll("-", "")}`,
            ownerUserId: userId,
            senderWalletId: input.senderWalletId,
            recipientHandle: input.recipientHandle.toLowerCase(),
            amount: BigInt(input.amount),
            currencyCode: input.currencyCode,
            countryCode: input.countryCode,
            environment: input.environment,
            message: input.message ?? null,
            frequency: input.frequency,
            intervalDays: input.intervalDays ?? null,
            nextExecutionAt: firstExecutionAt,
            endsAt,
            maxOccurrences: input.maxOccurrences ?? null,
            idempotencyKey: input.idempotencyKey,
            requestHash,
          },
        });
        await database.accessAudit.create({
          data: {
            actorUserId: userId,
            action: "transfer.scheduled.create",
            targetType: "scheduled_transfer",
            targetId: created.id,
            newValue: {
              status: created.status,
              nextExecutionAt: created.nextExecutionAt.toISOString(),
            },
          },
        });
        return created;
      });
      return this.serializeScheduled(item);
    } catch (error) {
      if (!uniqueError(error)) throw error;
      const concurrent = await findExisting();
      if (concurrent === null) throw error;
      return concurrent;
    }
  }

  listScheduled(userId: string) {
    return this.prisma.scheduledTransfer
      .findMany({ where: { ownerUserId: userId }, orderBy: { nextExecutionAt: "asc" }, take: 100 })
      .then((items) => items.map((item) => this.serializeScheduled(item)));
  }

  async listScheduledRuns(publicReference: string, userId: string, cursor?: unknown) {
    if (!/^str_[a-f0-9]{32}$/.test(publicReference))
      throw new NotFoundException("Scheduled transfer not found");
    if (
      cursor !== undefined &&
      (typeof cursor !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(cursor))
    )
      throw new BadRequestException("Invalid scheduled transfer history cursor");
    const schedule = await this.prisma.scheduledTransfer.findFirst({
      where: { publicReference, ownerUserId: userId },
      select: { id: true },
    });
    if (schedule === null) throw new NotFoundException("Scheduled transfer not found");
    const scope = { scheduledTransferId: schedule.id, scheduledTransfer: { ownerUserId: userId } };
    if (
      cursor !== undefined &&
      (await this.prisma.scheduledTransferRun.findFirst({
        where: { ...scope, id: cursor },
        select: { id: true },
      })) === null
    )
      throw new NotFoundException("Scheduled transfer history cursor not found");
    const pageSize = 30;
    const rows = await this.prisma.scheduledTransferRun.findMany({
      where: scope,
      orderBy: [{ scheduledAt: "desc" }, { id: "desc" }],
      ...(cursor === undefined ? {} : { cursor: { id: cursor }, skip: 1 }),
      take: pageSize + 1,
      select: {
        id: true,
        scheduledAt: true,
        status: true,
        failureCode: true,
        completedAt: true,
        scheduledTransfer: { select: { status: true, nextExecutionAt: true } },
        supportTicket: { select: { id: true, requesterUserId: true } },
        transfer: {
          select: {
            publicReference: true,
            status: true,
            initiatedByUserId: true,
            completedAt: true,
          },
        },
      },
    });
    const items = rows.slice(0, pageSize).map((run) => {
      const transfer = run.transfer?.initiatedByUserId === userId ? run.transfer : null;
      const status =
        transfer?.status === "REVERSED"
          ? "REVERSED"
          : run.status === "COMPLETED" && transfer?.status === "COMPLETED"
            ? "COMPLETED"
            : transfer?.status === "UNDER_REVIEW" || transfer?.status === "PENDING_CONFIRMATION"
              ? "UNDER_REVIEW"
              : run.status === "PROCESSING"
                ? "PROCESSING"
                : transfer?.status === "FAILED" ||
                    transfer?.status === "REJECTED" ||
                    transfer?.status === "CANCELLED"
                  ? "FAILED"
                  : run.failureCode === "EXECUTION_UNCONFIRMED" &&
                      run.scheduledTransfer.status === "PAUSED"
                    ? "UNDER_REVIEW"
                    : "UNCONFIRMED";
      return {
        id: run.id,
        scheduledAt: run.scheduledAt,
        completedAt:
          status === "COMPLETED" || status === "REVERSED"
            ? (run.completedAt ?? transfer?.completedAt ?? null)
            : null,
        status,
        supportTicketId:
          run.supportTicket?.requesterUserId === userId ? run.supportTicket.id : null,
        retryPending:
          status === "UNCONFIRMED" &&
          run.failureCode === "EXECUTION_UNCONFIRMED" &&
          run.scheduledTransfer.status === "ACTIVE" &&
          run.scheduledTransfer.nextExecutionAt.getTime() === run.scheduledAt.getTime(),
        transferReference: transfer?.publicReference ?? null,
      };
    });
    return {
      scheduleReference: publicReference,
      items,
      nextCursor: rows.length > pageSize ? (items.at(-1)?.id ?? null) : null,
    };
  }

  async transitionScheduled(
    publicReference: string,
    userId: string,
    status: "ACTIVE" | "PAUSED" | "CANCELLED",
  ) {
    const item = await this.prisma.scheduledTransfer.findFirst({
      where: { publicReference, ownerUserId: userId },
    });
    if (item === null) throw new NotFoundException("Scheduled transfer not found");
    if (item.status === status) return this.serializeScheduled(item);
    if (item.status === "COMPLETED" || item.status === "CANCELLED")
      throw new ConflictException("Scheduled transfer is final");
    const updated = await this.prisma.$transaction(async (database) => {
      const [changed] = await database.scheduledTransfer.updateManyAndReturn({
        where: {
          id: item.id,
          ownerUserId: userId,
          status: item.status,
          nextExecutionAt: item.nextExecutionAt,
        },
        data: { status },
      });
      if (changed === undefined)
        throw new ConflictException("Scheduled transfer changed; refresh before retrying");
      await database.accessAudit.create({
        data: {
          actorUserId: userId,
          action: "transfer.scheduled.status-change",
          targetType: "scheduled_transfer",
          targetId: item.id,
          previousValue: {
            status: item.status,
            nextExecutionAt: item.nextExecutionAt.toISOString(),
          },
          newValue: {
            status: changed.status,
            nextExecutionAt: changed.nextExecutionAt.toISOString(),
          },
        },
      });
      return changed;
    });
    return this.serializeScheduled(updated);
  }

  async listScheduledReconciliation(cursor?: unknown) {
    if (cursor !== undefined && (typeof cursor !== "string" || !scheduledRunIdPattern.test(cursor)))
      throw new BadRequestException("Invalid reconciliation cursor");
    const pageSize = 30;
    const rows = await this.prisma.scheduledTransferRun.findMany({
      where: {
        status: "FAILED",
        scheduledTransfer: { status: "PAUSED" },
        ...(cursor === undefined ? {} : { id: { lt: cursor } }),
      },
      orderBy: { id: "desc" },
      take: pageSize + 1,
      select: {
        id: true,
        scheduledAt: true,
        scheduledTransfer: {
          select: {
            publicReference: true,
            amount: true,
            currencyCode: true,
            environment: true,
            nextExecutionAt: true,
            failureAttempts: true,
          },
        },
      },
    });
    const items = rows
      .slice(0, pageSize)
      .map(({ id, scheduledAt, scheduledTransfer: schedule }) => ({
        id,
        scheduledAt,
        scheduleReference: schedule.publicReference,
        amount: schedule.amount.toString(),
        currencyCode: schedule.currencyCode,
        environment: schedule.environment,
        recordedRetries: schedule.failureAttempts,
        current: schedule.nextExecutionAt.getTime() === scheduledAt.getTime(),
      }));
    return { items, nextCursor: rows.length > pageSize ? (items.at(-1)?.id ?? null) : null };
  }

  async reconcileScheduledRun(runId: string, operatorReason: string, actorUserId: string) {
    const reason = operatorReason.trim();
    if (!scheduledRunIdPattern.test(runId) || reason.length < 5 || reason.length > 500)
      throw new BadRequestException("Invalid scheduled reconciliation");
    const result = await this.prisma.$transaction(async (database) => {
      const run = await database.scheduledTransferRun.findUnique({
        where: { id: runId },
        include: { scheduledTransfer: true },
      });
      if (run === null) throw new NotFoundException("Scheduled occurrence not found");
      const schedule = run.scheduledTransfer;
      const historical = run.scheduledAt < schedule.nextExecutionAt;
      if (
        run.status !== "FAILED" ||
        schedule.status !== "PAUSED" ||
        run.scheduledAt > schedule.nextExecutionAt
      )
        throw new ConflictException("This occurrence is not eligible for paused reconciliation");

      // Take the same schedule-row lock as the worker before reading any evidence.
      const locked = await database.scheduledTransfer.updateMany({
        where: { id: schedule.id, status: "PAUSED", nextExecutionAt: schedule.nextExecutionAt },
        data: { updatedAt: new Date() },
      });
      if (locked.count !== 1) throw new ConflictException("Scheduled occurrence changed");
      const key = scheduledDebitKey(schedule.id, run.scheduledAt);
      const transfer = await database.transfer.findUnique({
        where: {
          environment_initiatedByUserId_idempotencyKey: {
            environment: schedule.environment,
            initiatedByUserId: schedule.ownerUserId,
            idempotencyKey: key,
          },
        },
        include: { payment: { include: { ledgerTransaction: true } } },
      });
      const payment = transfer?.payment;
      const ledger = payment?.ledgerTransaction;
      const confirmed =
        transfer !== null &&
        (run.transferId === null || run.transferId === transfer.id) &&
        transfer.status === "COMPLETED" &&
        transfer.completedAt !== null &&
        transfer.completedAt >= run.createdAt &&
        transfer.requestHash ===
          requestHash({
            senderWalletId: schedule.senderWalletId,
            recipientHandle: schedule.recipientHandle,
            amount: schedule.amount.toString(),
            countryCode: schedule.countryCode,
            currencyCode: schedule.currencyCode,
            environment: schedule.environment,
            idempotencyKey: key,
            message: schedule.message ?? undefined,
          }) &&
        payment?.status === "COMPLETED" &&
        payment.completedAt !== null &&
        payment.idempotencyKey === `transfer:${key}` &&
        payment.amount === schedule.amount &&
        payment.payerWalletId === schedule.senderWalletId &&
        payment.initiatedByUserId === schedule.ownerUserId &&
        payment.currencyCode === schedule.currencyCode &&
        payment.countryCode === schedule.countryCode &&
        payment.environment === schedule.environment &&
        ledger?.status === "POSTED" &&
        ledger.postedAt !== null &&
        ledger.type === "INTERNAL_PAYMENT" &&
        ledger.businessReference === payment.publicReference &&
        ledger.correlationId === payment.id &&
        ledger.idempotencyKey === `payment:transfer:${key}` &&
        ledger.currencyCode === schedule.currencyCode &&
        ledger.countryCode === schedule.countryCode &&
        ledger.environment === schedule.environment;

      if (confirmed) {
        const prior =
          !historical && schedule.frequency === "MONTHLY"
            ? await database.scheduledTransferRun.findFirst({
                where: { scheduledTransferId: schedule.id, scheduledAt: { lt: run.scheduledAt } },
                orderBy: { scheduledAt: "asc" },
                select: { scheduledAt: true },
              })
            : null;
        const changed = await database.scheduledTransferRun.updateMany({
          where: { id: run.id, status: "FAILED", updatedAt: run.updatedAt },
          data: {
            status: "COMPLETED",
            completedAt: transfer.completedAt,
            transferId: transfer.id,
            failureCode: null,
            failureMessage: null,
          },
        });
        if (changed.count !== 1) throw new ConflictException("Scheduled occurrence changed");
        // Legacy workers advanced the schedule before the outcome was known.
        // A historical repair must not reinterpret its counters or scheduling state.
        if (!historical) {
          const next = nextScheduledOccurrence(
            schedule,
            run.scheduledAt,
            prior?.scheduledAt ?? run.scheduledAt,
          );
          await database.scheduledTransfer.update({
            where: { id: schedule.id },
            data: {
              completedOccurrences: { increment: 1 },
              failureAttempts: 0,
              ...(next === null ? { status: "COMPLETED" } : { nextExecutionAt: next }),
            },
          });
        }
      }
      const status = confirmed ? "CONFIRMED" : "UNRESOLVED";
      await database.accessAudit.create({
        data: {
          actorUserId,
          reason,
          action: "transfer.scheduled-reconciliation.check",
          targetType: "scheduled_transfer_run",
          targetId: run.id,
          previousValue: { status: run.status, scheduleStatus: schedule.status, historical },
          newValue: { status, transferReference: confirmed ? transfer.publicReference : null },
        },
      });
      return {
        schedule,
        historical,
        outcome: {
          status,
          transferReference: confirmed ? transfer.publicReference : null,
          postedAt: confirmed ? ledger.postedAt : null,
        },
      };
    });
    if (!result.historical && result.outcome.transferReference !== null)
      await this.notifyScheduledTransfer(
        result.schedule,
        runId,
        "completed",
        result.outcome.transferReference,
      );
    return result.outcome;
  }

  async runDueScheduledTransfers() {
    const now = new Date();
    const policy = await this.readScheduledRetryPolicy();
    const retryBefore = new Date(now.getTime() - policy.delayMinutes * 60_000);
    const leaseBefore = new Date(now.getTime() - Math.max(5, policy.delayMinutes) * 60_000);
    const due = await this.prisma.scheduledTransfer.findMany({
      where: {
        status: "ACTIVE",
        nextExecutionAt: { lte: now },
        runs: {
          none: {
            OR: [
              { status: "PROCESSING", updatedAt: { gt: leaseBefore } },
              { status: "FAILED", updatedAt: { gt: retryBefore } },
            ],
          },
        },
      },
      take: 50,
      orderBy: { nextExecutionAt: "asc" },
    });
    for (const schedule of due) await this.runScheduledTransfer(schedule.id);
  }

  private async runScheduledTransfer(id: string) {
    const schedule = await this.prisma.scheduledTransfer.findFirst({
      where: { id, status: "ACTIVE", nextExecutionAt: { lte: new Date() } },
    });
    if (schedule === null) return;
    const occurrenceAt = schedule.nextExecutionAt;
    const claim = await this.prisma.$transaction(async (database) => {
      const now = new Date();
      // Serialize claims and client transitions on the schedule row.
      const locked = await database.scheduledTransfer.updateMany({
        where: {
          id,
          status: "ACTIVE",
          nextExecutionAt: occurrenceAt,
          failureAttempts: schedule.failureAttempts,
        },
        data: { updatedAt: now },
      });
      if (locked.count !== 1) return null;
      const policy = await this.readScheduledRetryPolicy(database);
      const current = await database.scheduledTransferRun.findUnique({
        where: {
          scheduledTransferId_scheduledAt: { scheduledTransferId: id, scheduledAt: occurrenceAt },
        },
      });
      if (current === null && schedule.failureAttempts > 0) {
        // Legacy workers moved nextExecutionAt on failures, changing the debit key.
        // Do not guess which older key was committed.
        const legacy = await database.scheduledTransferRun.findFirst({
          where: { scheduledTransferId: id, scheduledAt: { lt: occurrenceAt }, status: "FAILED" },
          orderBy: { scheduledAt: "desc" },
        });
        if (legacy !== null) {
          await database.scheduledTransfer.update({ where: { id }, data: { status: "PAUSED" } });
          return { run: legacy, review: true as const };
        }
      }
      if (current === null) {
        return {
          run: await database.scheduledTransferRun.create({
            data: { scheduledTransferId: id, scheduledAt: occurrenceAt },
          }),
          review: false as const,
          retriesRemaining: policy.maxRetries,
        };
      }
      if (
        current.status === "COMPLETED" ||
        current.updatedAt.getTime() >
          now.getTime() -
            (current.status === "PROCESSING"
              ? Math.max(5, policy.delayMinutes)
              : policy.delayMinutes) *
              60_000
      )
        return null;
      if (current.transferId !== null || schedule.failureAttempts >= policy.maxRetries) {
        await database.scheduledTransfer.update({ where: { id }, data: { status: "PAUSED" } });
        if (current.transferId === null)
          await database.scheduledTransferRun.update({
            where: { id: current.id },
            data: { status: "FAILED", failureCode: "EXECUTION_UNCONFIRMED" },
          });
        return { run: current, review: true as const };
      }
      await database.scheduledTransfer.update({
        where: { id },
        data: { failureAttempts: { increment: 1 } },
      });
      return {
        run: await database.scheduledTransferRun.update({
          where: { id: current.id },
          data: { status: "PROCESSING", updatedAt: now },
        }),
        review: false as const,
        retriesRemaining: policy.maxRetries - schedule.failureAttempts - 1,
      };
    });
    if (claim === null) return;
    const { run } = claim;
    if (claim.review) {
      await this.notifyScheduledTransfer(
        schedule,
        run.id,
        "failed",
        undefined,
        "La programmation a été mise en pause. Le résultat doit être vérifié avant toute reprise.",
      );
      return;
    }
    const lease = { id: run.id, status: "PROCESSING" as const, updatedAt: run.updatedAt };
    try {
      // The first persisted run retains the original day even after February.
      // Never change a date that may already have been used as a debit key.
      const firstRun =
        schedule.frequency === "MONTHLY"
          ? await this.prisma.scheduledTransferRun.findFirst({
              where: { scheduledTransferId: id, scheduledAt: { lt: occurrenceAt } },
              orderBy: { scheduledAt: "asc" },
              select: { scheduledAt: true },
            })
          : null;
      const transfer = await this.createMansa(
        {
          senderWalletId: schedule.senderWalletId,
          recipientHandle: schedule.recipientHandle,
          amount: schedule.amount.toString(),
          currencyCode: schedule.currencyCode,
          countryCode: schedule.countryCode,
          environment: schedule.environment,
          ...(schedule.message === null ? {} : { message: schedule.message }),
          idempotencyKey: scheduledDebitKey(schedule.id, occurrenceAt),
        },
        schedule.ownerUserId,
      );
      if (transfer.status !== "COMPLETED") {
        const recorded = await this.prisma.$transaction(async (database) => {
          const locked = await database.scheduledTransfer.updateMany({
            where: { id, nextExecutionAt: occurrenceAt },
            data: { updatedAt: new Date() },
          });
          if (locked.count !== 1) return false;
          const changed = await database.scheduledTransferRun.updateMany({
            where: lease,
            data: {
              status: "FAILED",
              transferId: transfer.id,
              failureCode:
                transfer.status === "UNDER_REVIEW" ? "P2P_LIMIT_REVIEW" : "TRANSFER_NOT_COMPLETED",
            },
          });
          if (changed.count !== 1) return false;
          await database.scheduledTransfer.updateMany({
            where: { id, status: "ACTIVE", nextExecutionAt: occurrenceAt },
            data: { status: "PAUSED" },
          });
          return true;
        });
        if (recorded)
          await this.notifyScheduledTransfer(
            schedule,
            run.id,
            "failed",
            transfer.publicReference,
            "La programmation est en pause : le résultat du virement doit être vérifié.",
          );
        return;
      }
      const nextExecutionAt = nextScheduledOccurrence(
        schedule,
        occurrenceAt,
        firstRun?.scheduledAt ?? occurrenceAt,
      );
      const recorded = await this.prisma.$transaction(async (database) => {
        const locked = await database.scheduledTransfer.updateMany({
          where: { id, nextExecutionAt: occurrenceAt },
          data: { updatedAt: new Date() },
        });
        if (locked.count !== 1) return false;
        const changed = await database.scheduledTransferRun.updateMany({
          where: lease,
          data: {
            status: "COMPLETED",
            transferId: transfer.id,
            completedAt: new Date(),
            failureCode: null,
            failureMessage: null,
          },
        });
        if (changed.count !== 1) return false;
        await database.scheduledTransfer.update({
          where: { id },
          data: {
            completedOccurrences: { increment: 1 },
            failureAttempts: 0,
            nextExecutionAt: nextExecutionAt ?? occurrenceAt,
          },
        });
        if (nextExecutionAt === null) {
          await database.scheduledTransfer.updateMany({
            where: { id, status: { in: ["ACTIVE", "PAUSED"] } },
            data: { status: "COMPLETED" },
          });
        }
        return true;
      });
      if (recorded)
        await this.notifyScheduledTransfer(schedule, run.id, "completed", transfer.publicReference);
    } catch {
      const recorded = await this.prisma.$transaction(async (database) => {
        const locked = await database.scheduledTransfer.updateMany({
          where: { id, nextExecutionAt: occurrenceAt },
          data: { updatedAt: new Date() },
        });
        if (locked.count !== 1) return false;
        const changed = await database.scheduledTransferRun.updateMany({
          where: lease,
          data: { status: "FAILED", failureCode: "EXECUTION_UNCONFIRMED", failureMessage: null },
        });
        if (changed.count !== 1) return false;
        if (claim.retriesRemaining === 0)
          await database.scheduledTransfer.updateMany({
            where: { id, status: "ACTIVE", nextExecutionAt: occurrenceAt },
            data: { status: "PAUSED" },
          });
        return true;
      });
      if (recorded)
        await this.notifyScheduledTransfer(
          schedule,
          run.id,
          "failed",
          undefined,
          claim.retriesRemaining === 0
            ? "La programmation a été mise en pause. Le résultat doit être vérifié."
            : "Mansa vérifiera à nouveau la même occurrence après le délai de reprise.",
        );
    }
  }

  private async notifyScheduledTransfer(
    schedule: {
      ownerUserId: string;
      amount: bigint;
      currencyCode: string;
      countryCode: string;
      environment: string;
      publicReference: string;
    },
    runId: string,
    outcome: "completed" | "failed",
    transferReference?: string,
    failureMessage?: string,
  ) {
    if (this.notifications === undefined) return;
    try {
      await this.notifications.create(
        {
          recipientUserId: schedule.ownerUserId,
          type: `client.scheduled_transfer.${outcome}`,
          category: "TRANSACTION",
          priority: outcome === "failed" ? "HIGH" : "NORMAL",
          sensitivity: "PRIVATE",
          title:
            outcome === "completed" ? "Virement planifié exécuté" : "Virement planifié à vérifier",
          body:
            outcome === "completed"
              ? `Votre virement planifié de ${schedule.amount.toString()} ${schedule.currencyCode} a été exécuté.`
              : (failureMessage ??
                "Le résultat de votre virement planifié n’a pas encore été confirmé."),
          locale: "fr-FR",
          countryCode: schedule.countryCode,
          environment: schedule.environment,
          idempotencyKey: `scheduled-transfer-notification:${runId}:${outcome}`,
          source: "scheduled-transfer-processor",
          businessReference: schedule.publicReference,
          correlationId: transferReference ?? runId,
          metadata: { runId, outcome, transferReference: transferReference ?? null },
        },
        schedule.ownerUserId,
      );
    } catch {
      // Une notification ne doit jamais modifier le résultat financier déjà comptabilisé.
    }
  }

  private serializeScheduled<T extends { amount: bigint }>(item: T) {
    return { ...item, amount: item.amount.toString() };
  }

  async createClientPaymentRequest(
    input: CreateClientPaymentRequestDto,
    userId: string,
    expectedRecipientId?: string,
    expenseCollection?: { shareId: string; participantId: string },
  ) {
    const hash = clientPaymentRequestHash(input);
    const existing = await this.prisma.clientPaymentRequest.findUnique({
      where: {
        environment_requesterUserId_idempotencyKey: {
          environment: input.environment,
          requesterUserId: userId,
          idempotencyKey: input.idempotencyKey,
        },
      },
    });
    if (existing !== null) {
      if (expectedRecipientId !== undefined && existing.recipientUserId !== expectedRecipientId)
        throw new ConflictException("The saved payment request targets a different recipient");
      return this.resolveClientPaymentRequestIdempotency(existing, hash, userId);
    }
    const policyService = this.expiryPolicy;
    if (expenseCollection === undefined && policyService === undefined)
      throw new ServiceUnavailableException("Request expiry policy unavailable");

    try {
      const created = await this.prisma.$transaction(
        (database) =>
          this.createClientPaymentRequestWithClient(
            database,
            input,
            userId,
            hash,
            expectedRecipientId,
            expenseCollection,
          ),
        { isolationLevel: "Serializable" },
      );
      return this.serializeClientPaymentRequest(created);
    } catch (error) {
      if (serializationError(error))
        throw new ConflictException("Payment request was modified concurrently; retry safely");
      if (!uniqueError(error)) throw error;
      const concurrent = await this.prisma.clientPaymentRequest.findUnique({
        where: {
          environment_requesterUserId_idempotencyKey: {
            environment: input.environment,
            requesterUserId: userId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (concurrent === null) throw error;
      if (expectedRecipientId !== undefined && concurrent.recipientUserId !== expectedRecipientId)
        throw new ConflictException("The saved payment request targets a different recipient");
      return this.resolveClientPaymentRequestIdempotency(concurrent, hash, userId);
    }
  }

  private async createClientPaymentRequestWithClient(
    database: Prisma.TransactionClient,
    input: CreateClientPaymentRequestDto,
    userId: string,
    hash: string,
    expectedRecipientId?: string,
    expenseCollection?: { shareId: string; participantId: string },
  ) {
    const policyService = this.expiryPolicy;
    let expiresAt: Date;
    if (expenseCollection === undefined) {
      const policy = await policyService?.read(database);
      if (policy === undefined)
        throw new ServiceUnavailableException("Request expiry policy unavailable");
      expiresAt = new Date(Date.now() + policy.requestDays * 86_400_000);
    } else {
      if (input.expiresAt === undefined)
        throw new BadRequestException("Expense collection expiry is required");
      expiresAt = new Date(input.expiresAt);
      if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date())
        throw new BadRequestException("Payment request must expire in the future");
    }
    const requesterKyc = await database.kycProfile.findUnique({ where: { userId } });
    if (!isKycEligible(requesterKyc?.status, requesterKyc?.expiresAt))
      throw new ForbiddenException("Requester KYC approval is required");
    const handle = input.recipientHandle?.toLowerCase();
    const recipient =
      handle === undefined
        ? null
        : await database.userProfile.findFirst({
            where: {
              ...(expectedRecipientId === undefined ? {} : { userId: expectedRecipientId }),
              OR: [{ username: handle }, { mansaIdentifier: handle }],
            },
            include: {
              user: { select: { kycProfile: { select: { status: true, expiresAt: true } } } },
            },
          });
    if (
      (handle !== undefined && (recipient === null || recipient.userId === userId)) ||
      (expectedRecipientId !== undefined && recipient?.userId !== expectedRecipientId)
    )
      throw new NotFoundException("Recipient not found");
    if (
      recipient !== null &&
      !isKycEligible(recipient.user.kycProfile?.status, recipient.user.kycProfile?.expiresAt)
    )
      throw new BadRequestException("Recipient KYC approval is required");
    if (expenseCollection !== undefined) {
      if (
        input.amount === undefined ||
        input.reference === undefined ||
        expectedRecipientId === undefined
      )
        throw new BadRequestException("Expense collection context is incomplete");
      // Write the same row as close/cancel so issuance and finalization cannot cross.
      const open = await database.expenseShare.updateMany({
        where: {
          id: expenseCollection.shareId,
          publicReference: input.reference,
          creatorUserId: userId,
          environment: input.environment,
          countryCode: input.countryCode,
          currencyCode: input.currencyCode,
          status: "OPEN",
        },
        data: { status: "OPEN" },
      });
      if (open.count !== 1) throw new ConflictException("The expense share is already final");
    }
    const item = await database.clientPaymentRequest.create({
      data: {
        publicReference: `cpr_${randomUUID().replaceAll("-", "")}`,
        requesterUserId: userId,
        recipientUserId: recipient?.userId ?? null,
        recipientHandle: handle ?? null,
        amount: input.amount === undefined ? null : BigInt(input.amount),
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
        reason: input.reason?.trim() ?? null,
        reference: input.reference?.trim() ?? null,
        expiresAt,
        maxUses: input.maxUses ?? 1,
        idempotencyKey: input.idempotencyKey,
        requestHash: hash,
      },
    });
    if (expenseCollection !== undefined) {
      if (item.recipientUserId === null || item.amount === null)
        throw new ConflictException("The collection request is incomplete");
      const linked = await database.expenseShareParticipant.updateMany({
        where: {
          id: expenseCollection.participantId,
          expenseShareId: expenseCollection.shareId,
          userId: item.recipientUserId,
          amount: item.amount,
          status: "PENDING",
          paymentRequestPublicReference: null,
        },
        data: { paymentRequestPublicReference: item.publicReference },
      });
      if (linked.count !== 1)
        throw new ConflictException("The participant is no longer available for collection");
    }
    await database.clientPaymentRequestAudit.create({
      data: {
        clientPaymentRequestId: item.id,
        actorUserId: userId,
        action: "client.payment_request.create",
        details: {
          recipientUserId: recipient?.userId ?? null,
          hasFixedAmount: item.amount !== null,
        },
      },
    });
    if (recipient !== null && this.notifications !== undefined) {
      await this.notifications.createWithClient(
        database,
        {
          recipientUserId: recipient.userId,
          type:
            expenseCollection === undefined
              ? "client.payment_request.received"
              : "client.expense_share.received",
          category: "TRANSACTION",
          priority: "HIGH",
          sensitivity: "PRIVATE",
          title:
            expenseCollection === undefined
              ? "Demande d’argent reçue"
              : "Nouvelle dépense partagée",
          body:
            expenseCollection === undefined
              ? `Une demande de ${item.amount?.toString() ?? "montant libre"} ${item.currencyCode} vous attend.`
              : "Une part vous a été attribuée. Consultez le montant et l’échéance dans Activité.",
          locale: "fr-FR",
          countryCode: item.countryCode,
          environment: item.environment,
          idempotencyKey: `client-payment-request-notification:${item.id}`,
          source: "transfer-service",
          businessReference:
            expenseCollection === undefined
              ? item.publicReference
              : (input.reference ?? item.publicReference),
          correlationId: item.id,
          metadata: {
            kind: "CLIENT_PAYMENT_REQUEST",
            expiresAt: item.expiresAt.toISOString(),
          },
          expiresAt: item.expiresAt.toISOString(),
        },
        userId,
      );
    }
    return item;
  }

  async reconcileClientPaymentRequest(input: CreateClientPaymentRequestDto, userId: string) {
    const existing = await this.prisma.clientPaymentRequest.findUnique({
      where: {
        environment_requesterUserId_idempotencyKey: {
          environment: input.environment,
          requesterUserId: userId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      select: {
        id: true,
        publicReference: true,
        requesterUserId: true,
        requestHash: true,
        recipientHandle: true,
        amount: true,
        currencyCode: true,
        reason: true,
        reference: true,
        expiresAt: true,
        status: true,
        createdAt: true,
      },
    });
    if (existing === null) return { request: null };
    const item = this.resolveClientPaymentRequestIdempotency(
      existing,
      clientPaymentRequestHash(input),
      userId,
    );
    return {
      request: {
        id: item.id,
        publicReference: item.publicReference,
        recipientHandle: item.recipientHandle,
        amount: item.amount,
        currencyCode: item.currencyCode,
        reason: item.reason,
        reference: item.reference,
        expiresAt: item.expiresAt,
        status: item.status,
        createdAt: item.createdAt,
      },
    };
  }

  private payableRequestWhere(publicReference: string, userId: string) {
    return {
      publicReference,
      requesterUserId: { not: userId },
      OR: [{ recipientUserId: userId }, { recipientUserId: null }],
      status: "ACTIVE" as const,
      expiresAt: { gt: new Date() },
    };
  }

  async readSharedPaymentRequest(publicReference: string, userId: string) {
    if (!/^cpr_[a-f0-9]{32}$/.test(publicReference))
      throw new NotFoundException("Payment request is not available");
    const item = await this.prisma.clientPaymentRequest.findFirst({
      where: this.payableRequestWhere(publicReference, userId),
      select: {
        id: true,
        publicReference: true,
        recipientUserId: true,
        recipientHandle: true,
        amount: true,
        currencyCode: true,
        reason: true,
        reference: true,
        expiresAt: true,
        status: true,
        createdAt: true,
        requester: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
      },
    });
    if (item === null) throw new NotFoundException("Payment request is not available");
    const { recipientUserId, requester, ...request } = item;
    return {
      ...this.serializeClientPaymentRequest(request),
      audience: "RECEIVED" as const,
      requester: requester.profile,
      canDecline: recipientUserId === userId,
    };
  }

  async quoteClientPaymentRequest(
    publicReference: string,
    input: QuoteClientPaymentRequestDto,
    userId: string,
  ) {
    const item = await this.prisma.clientPaymentRequest.findFirst({
      where: this.payableRequestWhere(publicReference, userId),
    });
    if (item === null || item.expiresAt <= new Date())
      throw new NotFoundException("Payment request is not available");
    const amount = item.amount?.toString() ?? input.amount;
    if (amount === undefined)
      throw new BadRequestException("An amount is required for this payment request");
    const pricing = await this.resolveInternalTransferPricing(this.prisma, {
      amount,
      currencyCode: item.currencyCode,
      countryCode: item.countryCode,
      environment: item.environment,
    });
    return {
      publicReference: item.publicReference,
      amount,
      feeAmount: pricing.feeAmount.toString(),
      taxAmount: pricing.taxAmount.toString(),
      totalDebit: (BigInt(amount) + pricing.totalFeeAmount).toString(),
      currencyCode: item.currencyCode,
      countryCode: item.countryCode,
      environment: item.environment,
      pricingRuleId: pricing.ruleId,
      pricingRuleVersion: pricing.ruleVersion,
    };
  }

  async createBeneficiary(input: CreateClientBeneficiaryDto, userId: string) {
    const handle = input.recipientHandle.toLowerCase();
    const recipient = await this.prisma.userProfile.findFirst({
      where: { OR: [{ username: handle }, { mansaIdentifier: handle }] },
    });
    if (recipient === null || recipient.userId === userId)
      throw new NotFoundException("Recipient not found");
    const item = await this.prisma.clientBeneficiary.upsert({
      where: {
        ownerUserId_recipientUserId: { ownerUserId: userId, recipientUserId: recipient.userId },
      },
      update: { nickname: input.nickname?.trim() ?? null, status: "ACTIVE" },
      create: {
        ownerUserId: userId,
        recipientUserId: recipient.userId,
        nickname: input.nickname?.trim() ?? null,
      },
    });
    await this.prisma.clientBeneficiaryAudit.create({
      data: { beneficiaryId: item.id, actorUserId: userId, action: "client.beneficiary.save" },
    });
    return item;
  }
  async listBeneficiaries(userId: string) {
    const items = await this.prisma.clientBeneficiary.findMany({
      where: { ownerUserId: userId },
      include: {
        recipient: {
          select: {
            profile: { select: { firstName: true, mansaIdentifier: true, username: true } },
          },
        },
      },
      orderBy: [{ isFavorite: "desc" }, { updatedAt: "desc" }],
    });
    return Promise.all(
      items.map(async (item) => {
        const lastTransfer = await this.prisma.transfer.findFirst({
          where: { initiatedByUserId: userId, recipientUserId: item.recipientUserId },
          select: { completedAt: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        });
        return {
          ...item,
          lastTransferAt: lastTransfer?.completedAt ?? lastTransfer?.createdAt ?? null,
          availableTransferMethods: ["MANSA_INTERNAL"],
        };
      }),
    );
  }
  async updateBeneficiary(id: string, input: UpdateClientBeneficiaryDto, userId: string) {
    const item = await this.prisma.clientBeneficiary.findFirst({
      where: { id, ownerUserId: userId },
    });
    if (item === null) throw new NotFoundException("Beneficiary not found");
    const updated = await this.prisma.clientBeneficiary.update({
      where: { id },
      data: {
        ...(input.nickname === undefined ? {} : { nickname: input.nickname.trim() }),
        ...(input.isFavorite === undefined ? {} : { isFavorite: input.isFavorite }),
        ...(input.status === undefined ? {} : { status: input.status }),
      },
    });
    await this.prisma.clientBeneficiaryAudit.create({
      data: { beneficiaryId: id, actorUserId: userId, action: "client.beneficiary.update" },
    });
    return updated;
  }
  async reportBeneficiary(id: string, input: CreateBeneficiaryReportDto, userId: string) {
    const beneficiary = await this.prisma.clientBeneficiary.findFirst({ where: { id } });
    if (beneficiary?.ownerUserId !== userId) throw new NotFoundException("Beneficiary not found");
    return this.prisma.clientBeneficiaryReport.create({
      data: {
        publicReference: `cbr_${randomUUID().replaceAll("-", "")}`,
        beneficiaryId: id,
        reporterUserId: userId,
        reason: input.reason.trim(),
        countryCode: input.countryCode,
        environment: input.environment,
        locale: input.locale,
      },
    });
  }
  listBeneficiaryReports() {
    return this.prisma.clientBeneficiaryReport.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }
  async updateBeneficiaryReport(id: string, input: UpdateBeneficiaryReportDto, userId: string) {
    const report = await this.prisma.clientBeneficiaryReport.findUnique({ where: { id } });
    if (report === null) throw new NotFoundException("Beneficiary report not found");
    const updated = await this.prisma.clientBeneficiaryReport.update({
      where: { id },
      data: {
        status: input.status,
        resolutionNote: input.resolutionNote?.trim() ?? null,
        assignedToUserId: userId,
      },
    });
    if (this.notifications !== undefined) {
      try {
        await this.notifications.create(
          {
            recipientUserId: report.reporterUserId,
            type: `client.beneficiary_report.${input.status.toLowerCase()}`,
            category: "SECURITY",
            priority: "HIGH",
            sensitivity: "PRIVATE",
            title: "Mise à jour de votre signalement",
            body: `Votre signalement ${report.publicReference} est maintenant ${input.status}.`,
            locale: report.locale,
            countryCode: report.countryCode,
            environment: report.environment,
            idempotencyKey: `beneficiary-report-status:${report.id}:${input.status}`,
            source: "mansa-control",
            businessReference: report.publicReference,
            correlationId: report.id,
          },
          userId,
        );
      } catch {
        /* la décision est déjà enregistrée */
      }
    }
    return updated;
  }
  private expenseShareReference(userId: string, key: string) {
    return `exp_${createHash("sha256")
      .update(JSON.stringify(["expense-share", userId, key]))
      .digest("hex")
      .slice(0, 32)}`;
  }

  async reconcileExpenseShare(input: CreateExpenseShareDto, userId: string) {
    if (input.clientRequestKey === undefined)
      throw new BadRequestException("A recovery key is required");
    const publicReference = this.expenseShareReference(userId, input.clientRequestKey);
    const saved = await this.prisma.expenseShare.findFirst({
      where: { publicReference, creatorUserId: userId },
      include: { participants: true, expenseGroup: { select: { publicReference: true } } },
    });
    if (saved === null) return null;
    const { expenseGroup, ...share } = saved;
    const expected = new Map(
      input.participants.map((part) => [part.participantRef.trim().toLowerCase(), part]),
    );
    if (
      saved.totalAmount.toString() !== input.totalAmount ||
      saved.currencyCode !== input.currencyCode ||
      saved.countryCode !== input.countryCode ||
      saved.environment !== input.environment ||
      saved.description !== (input.description?.trim() ?? null) ||
      saved.sourceTransactionId !== (input.sourceTransactionId ?? null) ||
      (input.expenseGroupReference === undefined
        ? expenseGroup !== null &&
          expenseGroup.publicReference !== `exg_${publicReference.slice(4)}`
        : expenseGroup?.publicReference !== input.expenseGroupReference) ||
      saved.participants.length !== expected.size ||
      saved.participants.some((part) => {
        const original = expected.get(part.participantRef);
        return (
          original?.amount !== part.amount.toString() ||
          (original.externalGuest === true && part.userId !== null)
        );
      })
    )
      throw new ConflictException("The original expense share details do not match");
    return share;
  }

  async createExpenseShare(input: CreateExpenseShareDto, userId: string) {
    if (input.participants.length === 0)
      throw new BadRequestException("At least one participant is required");
    const participantRefs = input.participants.map((item) =>
      item.participantRef.trim().toLowerCase(),
    );
    if (new Set(participantRefs).size !== participantRefs.length)
      throw new BadRequestException("Each expense-share participant must be unique");
    const total = BigInt(input.totalAmount);
    const allocated = input.participants.reduce((sum, item) => sum + BigInt(item.amount), 0n);
    if (allocated > total) throw new BadRequestException("Allocations exceed total amount");
    const publicReference =
      input.clientRequestKey === undefined
        ? `exp_${randomUUID().replaceAll("-", "")}`
        : this.expenseShareReference(userId, input.clientRequestKey);
    const recover = () =>
      input.clientRequestKey === undefined
        ? Promise.resolve(null)
        : this.reconcileExpenseShare(input, userId);
    const prior = await recover();
    if (prior !== null) return prior;
    const share = await (async () => {
      try {
        return await this.prisma.$transaction(async (database) => {
          const expenseGroup =
            input.expenseGroupReference === undefined
              ? null
              : await database.expenseGroup.findFirst({
                  where: {
                    publicReference: input.expenseGroupReference,
                    memberships: { some: { userId } },
                  },
                  select: {
                    id: true,
                    countryCode: true,
                    environment: true,
                    memberships: { select: { userId: true } },
                  },
                });
          if (input.expenseGroupReference !== undefined && expenseGroup === null)
            throw new NotFoundException("Expense group not found");
          if (
            expenseGroup !== null &&
            (expenseGroup.countryCode !== input.countryCode ||
              expenseGroup.environment !== input.environment)
          )
            throw new BadRequestException("Expense group context does not match the share");
          if (input.sourceTransactionId !== undefined) {
            const sourceEntry = await database.ledgerEntry.findFirst({
              where: {
                transactionId: input.sourceTransactionId,
                direction: "DEBIT",
                status: "POSTED",
                account: { wallet: { ownerUserId: userId } },
              },
              select: { amount: true, currencyCode: true, fractionalAtoms: true },
              orderBy: { sequence: "asc" },
            });
            if (sourceEntry === null) throw new NotFoundException("Source transaction not found");
            if (sourceEntry.fractionalAtoms !== 0)
              throw new BadRequestException(
                "Fractional expenses cannot be shared without rounding",
              );
            if (sourceEntry.amount !== total || sourceEntry.currencyCode !== input.currencyCode)
              throw new BadRequestException("Expense share must match its source transaction");
            const existingShare = await database.expenseShare.findFirst({
              where: { creatorUserId: userId, sourceTransactionId: input.sourceTransactionId },
              select: { id: true },
            });
            if (existingShare !== null)
              throw new ConflictException("An expense share already exists for this transaction");
          }
          const participants = [] as {
            participantRef: string;
            amount: bigint;
            userId: string | null;
          }[];
          const assignedUsers = new Set<string>();
          let guests = 0;
          const eligibleMembers =
            expenseGroup === null
              ? null
              : new Set(expenseGroup.memberships.map((member) => member.userId));
          for (const item of input.participants) {
            const participantRef = item.participantRef.trim().toLowerCase();
            if (item.externalGuest === true) {
              if (!/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .’'_-]{0,59}$/u.test(participantRef))
                throw new BadRequestException("An external guest needs a valid display name");
              guests++;
              participants.push({ participantRef, amount: BigInt(item.amount), userId: null });
              continue;
            }
            const profileLookup = {
              where: { OR: [{ username: participantRef }, { mansaIdentifier: participantRef }] },
              select: { userId: true } as const,
            };
            const profile =
              eligibleMembers === null
                ? await database.userProfile.findFirst(profileLookup)
                : await database.userProfile
                    .findMany({ ...profileLookup, take: 2 })
                    .then((matches) => {
                      if (
                        matches.length !== 1 ||
                        matches[0] === undefined ||
                        !eligibleMembers.has(matches[0].userId)
                      )
                        throw new BadRequestException(
                          "Each participant must match a unique member of this expense group",
                        );
                      return matches[0];
                    });
            if (profile?.userId === userId) {
              throw new BadRequestException("The creator cannot be an expense-share participant");
            }
            if (profile !== null) {
              if (assignedUsers.has(profile.userId))
                throw new BadRequestException("Each Mansa account can receive only one share");
              assignedUsers.add(profile.userId);
            }
            participants.push({
              participantRef,
              amount: BigInt(item.amount),
              userId: profile?.userId ?? null,
            });
          }
          const policy = await this.expiryPolicy?.read(database);
          if (policy === undefined)
            throw new ServiceUnavailableException("Expense share expiry policy unavailable");
          const collectionExpiresAt = new Date(Date.now() + policy.shareDays * 86_400_000);
          let expenseGroupId = expenseGroup?.id ?? null;
          if (
            expenseGroupId === null &&
            this.conversations !== undefined &&
            assignedUsers.size + guests === participants.length
          ) {
            if (participants.length === 1 && assignedUsers.size === 1) {
              const [recipientId] = assignedUsers;
              if (recipientId !== undefined)
                await this.conversations.ensureDirectWithClient(database, {
                  firstUserId: userId,
                  secondUserId: recipientId,
                  countryCode: input.countryCode,
                  environment: input.environment,
                });
            } else if (participants.length > 1 && assignedUsers.size > 0) {
              const memberUserIds = [...assignedUsers];
              const group = await database.expenseGroup.create({
                data: {
                  publicReference: `exg_${publicReference.slice(4)}`,
                  ownerUserId: userId,
                  name: "Dépense partagée",
                  countryCode: input.countryCode,
                  environment: input.environment,
                  memberships: {
                    create: [
                      { userId, role: "OWNER" },
                      ...memberUserIds.map((id) => ({ userId: id, role: "MEMBER" as const })),
                    ],
                  },
                },
                select: { id: true },
              });
              expenseGroupId = group.id;
              await this.conversations.ensureExpenseGroupWithClient(database, {
                expenseGroupId,
                ownerUserId: userId,
                memberUserIds,
                countryCode: input.countryCode,
                environment: input.environment,
              });
            }
          }
          const createdShare = await database.expenseShare.create({
            data: {
              publicReference,
              creatorUserId: userId,
              sourceTransactionId: input.sourceTransactionId ?? null,
              expenseGroupId,
              totalAmount: total,
              currencyCode: input.currencyCode,
              countryCode: input.countryCode,
              environment: input.environment,
              description: input.description?.trim() ?? null,
              collectionExpiresAt,
              participants: { create: participants },
            },
            include: { participants: true },
          });
          return createdShare;
        });
      } catch (error) {
        if (input.clientRequestKey !== undefined && uniqueError(error)) {
          const previous = await recover();
          if (previous !== null) return null;
        }
        if (input.sourceTransactionId !== undefined && uniqueError(error))
          throw new ConflictException("An expense share already exists for this transaction");
        throw error;
      }
    })();
    if (share === null) {
      const recovered = await recover();
      if (recovered === null)
        throw new ConflictException("The expense share could not be verified");
      return recovered;
    }
    for (const participant of share.participants) {
      if (participant.userId === null || participant.userId === userId) continue;
      try {
        await this.issueExpenseCollection(share, participant, userId, participant.userId);
      } catch {
        // A share remains durable when a participant cannot receive a request.
      }
    }
    return this.prisma.expenseShare.findUniqueOrThrow({
      where: { id: share.id },
      include: { participants: true },
    });
  }
  private issueExpenseCollection(
    share: Pick<
      Prisma.ExpenseShareGetPayload<object>,
      | "id"
      | "publicReference"
      | "currencyCode"
      | "countryCode"
      | "environment"
      | "createdAt"
      | "description"
    > & { collectionExpiresAt?: Date | null },
    participant: { id: string; participantRef: string; amount: bigint },
    userId: string,
    recipientId: string,
  ) {
    return this.createClientPaymentRequest(
      this.expenseCollectionInput(share, participant),
      userId,
      recipientId,
      { shareId: share.id, participantId: participant.id },
    );
  }

  private expenseCollectionInput(
    share: {
      id: string;
      publicReference: string;
      currencyCode: string;
      countryCode: string;
      environment: string;
      createdAt: Date;
      description: string | null;
      collectionExpiresAt?: Date | null;
    },
    participant: { participantRef: string; amount: bigint },
  ): CreateClientPaymentRequestDto {
    return {
      recipientHandle: participant.participantRef,
      amount: participant.amount.toString(),
      currencyCode: share.currencyCode,
      countryCode: share.countryCode,
      environment: share.environment,
      idempotencyKey: `expense-share:${share.id}:${participant.participantRef}`,
      expiresAt: this.expenseCollectionDeadline(share).toISOString(),
      reason: share.description ?? "Partage de dépense",
      reference: share.publicReference,
    };
  }

  private async collectableExpensePart(
    database: Pick<Prisma.TransactionClient, "expenseShare">,
    ref: string,
    participantId: string,
    userId: string,
  ) {
    const share = await database.expenseShare.findFirst({
      where: { publicReference: ref, creatorUserId: userId, status: "OPEN" },
      include: { participants: { where: { id: participantId, status: "PENDING" } } },
    });
    const participant = share?.participants[0];
    if (share === null || participant === undefined)
      throw new NotFoundException("Expense share participant not found");
    if (participant.userId === null || participant.userId === userId)
      throw new ConflictException("Participant is not eligible for a payment request");
    return { share, participant, recipientId: participant.userId };
  }

  async sendExpenseShareParticipantRequestIdempotent(
    ref: string,
    participantId: string,
    userId: string,
    headerKey: unknown,
    body: unknown = {},
  ) {
    const key = requireIdempotencyKey(headerKey);
    if (
      body === null ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).length !== 0
    )
      throw new BadRequestException("Expense collection requires an empty body");
    const { share } = await this.collectableExpensePart(this.prisma, ref, participantId, userId);
    try {
      const response = await withSerializationRetry(() =>
        executeFinancialIdempotency(
          this.prisma,
          {
            userId,
            route: "POST /v1/transfers/expense-shares/:publicReference/send/:participantId",
            key,
            request: { publicReference: ref, participantId, environment: share.environment },
          },
          (database) => this.sendExpenseCollectionWithClient(database, ref, participantId, userId),
          "Serializable",
        ),
      );
      return response.body;
    } catch (error) {
      if (serializationError(error) || uniqueError(error))
        throw new ConflictException(
          "Expense collection is being processed; retry the same request",
        );
      throw error;
    }
  }

  private async sendExpenseCollectionWithClient(
    database: Prisma.TransactionClient,
    ref: string,
    participantId: string,
    userId: string,
  ) {
    const { share, participant, recipientId } = await this.collectableExpensePart(
      database,
      ref,
      participantId,
      userId,
    );
    const input = this.expenseCollectionInput(share, participant);
    const hash = clientPaymentRequestHash(input);
    let linked = participant.paymentRequestPublicReference;
    if (linked === null) {
      const existing = await database.clientPaymentRequest.findUnique({
        where: {
          environment_requesterUserId_idempotencyKey: {
            environment: share.environment,
            requesterUserId: userId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (existing !== null)
        throw new ConflictException(
          "An existing collection request is not linked to this participant",
        );
      const created = await this.createClientPaymentRequestWithClient(
        database,
        input,
        userId,
        hash,
        recipientId,
        { shareId: share.id, participantId },
      );
      const saved = await database.expenseShareParticipant.findUnique({
        where: { id: participantId },
      });
      linked = saved?.paymentRequestPublicReference ?? null;
      if (linked !== created.publicReference)
        throw new ConflictException("The linked payment request could not be verified");
    }
    const request = await database.clientPaymentRequest.findUnique({
      where: { publicReference: linked },
    });
    if (
      request?.requesterUserId !== userId ||
      request.recipientUserId !== recipientId ||
      request.requestHash !== hash ||
      request.amount !== participant.amount ||
      request.currencyCode !== share.currencyCode ||
      request.countryCode !== share.countryCode ||
      request.environment !== share.environment ||
      request.reference !== ref ||
      request.idempotencyKey !== input.idempotencyKey
    )
      throw new ConflictException("The linked payment request does not match this expense share");
    return {
      status: 201,
      body: { id: participantId, paymentRequestPublicReference: linked, status: "PENDING" },
    };
  }

  private expenseCollectionDeadline(share: { createdAt: Date; collectionExpiresAt?: Date | null }) {
    return (
      share.collectionExpiresAt ??
      new Date(share.createdAt.getTime() + legacyExpenseCollectionWindowMs)
    );
  }
  async sendExpenseShareParticipantRequest(ref: string, participantId: string, userId: string) {
    const read = () =>
      this.prisma.expenseShare.findFirst({
        where: { publicReference: ref, creatorUserId: userId, status: "OPEN" },
        include: { participants: { where: { id: participantId, status: "PENDING" } } },
      });
    const share = await read();
    const participant = share?.participants[0];
    if (!share || !participant) throw new NotFoundException("Expense share participant not found");
    if (participant.userId === null || participant.userId === userId)
      throw new ConflictException("Participant is not eligible for a payment request");
    if (participant.paymentRequestPublicReference === null) {
      await this.issueExpenseCollection(share, participant, userId, participant.userId);
    }
    const confirmed = (await read())?.participants[0]?.paymentRequestPublicReference;
    if (!confirmed) throw new ConflictException("The linked payment request could not be verified");
    return { id: participantId, paymentRequestPublicReference: confirmed, status: "PENDING" };
  }
  async createExpenseGroup(input: CreateExpenseGroupDto, userId: string) {
    const handles = input.memberHandles
      .map((handle) => handle.trim().toLowerCase())
      .filter(Boolean);
    if (new Set(handles).size !== handles.length)
      throw new BadRequestException("Each expense-group member must be unique");
    const profiles =
      handles.length === 0
        ? []
        : await this.prisma.userProfile.findMany({
            where: {
              OR: handles.flatMap((handle) => [{ username: handle }, { mansaIdentifier: handle }]),
            },
            select: { userId: true, username: true, mansaIdentifier: true, firstName: true },
          });
    const members = handles.map((handle) => {
      const matches = profiles.filter(
        (profile) => profile.username === handle || profile.mansaIdentifier === handle,
      );
      if (matches.length !== 1 || matches[0] === undefined)
        throw new NotFoundException("Every expense-group member must match a unique Mansa account");
      return matches[0];
    });
    if (new Set(members.map((member) => member.userId)).size !== members.length)
      throw new BadRequestException("Each expense-group member must be unique");
    if (members.some((profile) => profile.userId === userId))
      throw new BadRequestException("The group owner is added automatically");
    return this.prisma.$transaction(async (database) => {
      const group = await database.expenseGroup.create({
        data: {
          publicReference: `exg_${randomUUID().replaceAll("-", "")}`,
          ownerUserId: userId,
          name: input.name.trim(),
          description: input.description?.trim() ?? null,
          countryCode: input.countryCode,
          environment: input.environment,
          memberships: {
            create: [
              { userId, role: "OWNER" },
              ...members.map((profile) => ({ userId: profile.userId, role: "MEMBER" as const })),
            ],
          },
        },
        include: { memberships: true },
      });
      if (this.conversations !== undefined)
        await this.conversations.ensureExpenseGroupWithClient(database, {
          expenseGroupId: group.id,
          ownerUserId: userId,
          memberUserIds: members.map((profile) => profile.userId),
          countryCode: input.countryCode,
          environment: input.environment,
        });
      return {
        ...group,
        members: members.map((profile) => ({
          role: "MEMBER" as const,
          firstName: profile.firstName,
          mansaIdentifier: profile.mansaIdentifier,
        })),
      };
    });
  }
  async listExpenseGroups(userId: string) {
    const groups = await this.prisma.expenseGroup.findMany({
      where: { memberships: { some: { userId } } },
      include: {
        memberships: {
          include: {
            user: { include: { profile: { select: { firstName: true, mansaIdentifier: true } } } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    return groups.map(({ memberships, ...group }) => ({
      ...group,
      members: memberships
        .filter((membership) => membership.userId !== userId)
        .map(({ user, role }) => ({
          role,
          firstName: user.profile?.firstName ?? "Membre Mansa",
          mansaIdentifier: user.profile?.mansaIdentifier ?? null,
        })),
    }));
  }
  async listExpenseShares(userId: string) {
    await this.expireDueExpenseShareRequests();
    await this.expireUnsentExpenseShareParts(new Date(), userId);
    return this.prisma.expenseShare.findMany({
      where: { creatorUserId: userId },
      include: { participants: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async listExpenseShareActivity(userId: string, reference?: unknown) {
    if (
      reference !== undefined &&
      (typeof reference !== "string" || !/^exp_[a-f0-9]{32}$/.test(reference))
    )
      return [];
    const now = new Date();
    const parts = await this.prisma.expenseShareParticipant.findMany({
      where: {
        OR: [
          { expenseShare: { creatorUserId: userId } },
          { userId, paymentRequestPublicReference: { not: null } },
        ],
        ...(reference === undefined ? {} : { expenseShare: { publicReference: reference } }),
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 100,
      select: {
        id: true,
        userId: true,
        status: true,
        amount: true,
        updatedAt: true,
        paymentRequestPublicReference: true,
        expenseShare: {
          select: {
            publicReference: true,
            creatorUserId: true,
            currencyCode: true,
            createdAt: true,
            collectionExpiresAt: true,
            status: true,
          },
        },
      },
    });
    const references = parts.flatMap(({ paymentRequestPublicReference }) =>
      paymentRequestPublicReference === null ? [] : [paymentRequestPublicReference],
    );
    const requests =
      references.length === 0
        ? []
        : await this.prisma.clientPaymentRequest.findMany({
            where: { publicReference: { in: references } },
            select: {
              publicReference: true,
              reference: true,
              requesterUserId: true,
              recipientUserId: true,
              currencyCode: true,
              amount: true,
              status: true,
              expiresAt: true,
              acceptedPayment: { select: { status: true, ledgerTransactionId: true } },
            },
          });
    const byReference = new Map(requests.map((request) => [request.publicReference, request]));
    return parts.map((part) => {
      const { expenseShare: share } = part;
      const found =
        part.paymentRequestPublicReference === null
          ? undefined
          : byReference.get(part.paymentRequestPublicReference);
      const request =
        found?.reference === share.publicReference &&
        found.requesterUserId === share.creatorUserId &&
        found.recipientUserId === part.userId &&
        found.amount === part.amount &&
        found.currencyCode === share.currencyCode
          ? found
          : undefined;
      const incoming = share.creatorUserId !== userId;
      const expiresAt =
        part.userId === null ? null : (request?.expiresAt ?? this.expenseCollectionDeadline(share));
      let status: string = part.status;
      if (part.status === "PENDING") {
        if (share.status === "CANCELLED" || share.status === "CLOSED") status = "CANCELLED";
        else if (part.userId === null) status = "GUEST";
        else if (request?.status === "ACCEPTED") status = "PAID";
        else if (
          request?.status === "DECLINED" ||
          request?.status === "CANCELLED" ||
          request?.status === "EXPIRED"
        )
          status = request.status;
        else if (expiresAt !== null && expiresAt <= now) status = "EXPIRED";
        else if (request?.status !== "ACTIVE") status = "UNSENT";
      }
      return {
        id: part.id,
        shareReference: share.publicReference,
        perspective: incoming ? "RECEIVED" : "SENT",
        amount: part.amount.toString(),
        currencyCode: share.currencyCode,
        status,
        updatedAt: part.updatedAt,
        expiresAt,
        ...(status === "PAID" &&
        request?.acceptedPayment?.status === "COMPLETED" &&
        request.acceptedPayment.ledgerTransactionId !== null
          ? { ledgerTransactionId: request.acceptedPayment.ledgerTransactionId }
          : {}),
        ...(incoming && status === "PENDING" && request?.status === "ACTIVE"
          ? { requestReference: request.publicReference }
          : {}),
      };
    });
  }

  async expireUnsentExpenseShareParts(now = new Date(), creatorUserId?: string) {
    const updated = await this.prisma.expenseShareParticipant.updateMany({
      where: {
        status: "PENDING",
        userId: { not: null },
        paymentRequestPublicReference: null,
        expenseShare: {
          status: "OPEN",
          OR: [
            { collectionExpiresAt: { lte: now } },
            {
              collectionExpiresAt: null,
              createdAt: { lte: new Date(now.getTime() - legacyExpenseCollectionWindowMs) },
            },
          ],
          ...(creatorUserId === undefined ? {} : { creatorUserId }),
        },
      },
      data: { status: "EXPIRED" },
    });
    return updated.count;
  }

  async findExpenseShareForSource(transactionId: string, userId: string) {
    const share = await this.prisma.expenseShare.findFirst({
      where: { creatorUserId: userId, sourceTransactionId: transactionId },
      include: { participants: true },
    });
    return { share };
  }

  async findOwnedExpenseShare(publicReference: string, userId: string) {
    if (!/^exp_[a-f0-9]{32}$/.test(publicReference))
      throw new NotFoundException("Expense share not found");
    const share = await this.prisma.expenseShare.findFirst({
      where: { publicReference, creatorUserId: userId },
      include: { participants: true },
    });
    if (share === null) throw new NotFoundException("Expense share not found");
    return share;
  }

  /**
   * A payment request remains the sole collection attempt. This only keeps
   * the non-financial expense-share projection in sync with expired requests.
   */
  async expireDueExpenseShareRequests(now = new Date()) {
    const due = await this.prisma.clientPaymentRequest.findMany({
      where: { status: "ACTIVE", expiresAt: { lte: now } },
      select: { id: true, publicReference: true },
      take: 500,
    });
    if (due.length === 0) return 0;
    await this.prisma.$transaction(async (database) => {
      for (const request of due) {
        const updated = await database.clientPaymentRequest.updateMany({
          where: { id: request.id, status: "ACTIVE", expiresAt: { lte: now } },
          data: { status: "EXPIRED" },
        });
        if (updated.count === 0) continue;
        await database.expenseShareParticipant.updateMany({
          where: {
            paymentRequestPublicReference: request.publicReference,
            status: "PENDING",
          },
          data: { status: "EXPIRED" },
        });
      }
    });
    return due.length;
  }
  async transitionExpenseShare(
    publicReference: string,
    userId: string,
    status: "CLOSED" | "CANCELLED",
  ) {
    const share = await this.prisma.expenseShare.findFirst({
      where: { publicReference, creatorUserId: userId },
    });
    if (share === null) throw new NotFoundException("Expense share not found");
    const updated = await this.prisma.$transaction(
      async (database) => {
        const changed = await database.expenseShare.updateMany({
          where: { id: share.id, creatorUserId: userId, status: "OPEN" },
          data: { status },
        });
        if (changed.count !== 1) throw new ConflictException("Expense share is already final");
        await database.clientPaymentRequest.updateMany({
          where: {
            requesterUserId: userId,
            reference: share.publicReference,
            idempotencyKey: { startsWith: `expense-share:${share.id}:` },
            status: "ACTIVE",
          },
          data: { status: "CANCELLED" },
        });
        await database.expenseShareParticipant.updateMany({
          where: { expenseShareId: share.id, status: "PENDING" },
          data: { status: "CANCELLED" },
        });
        return database.expenseShare.findUniqueOrThrow({
          where: { id: share.id },
          include: { participants: true },
        });
      },
      { isolationLevel: "Serializable" },
    );
    if (status === "CANCELLED" && this.notifications !== undefined) {
      for (const participant of updated.participants) {
        if (participant.userId === null || participant.status !== "CANCELLED") continue;
        try {
          await this.notifications.create(
            {
              recipientUserId: participant.userId,
              type: "client.expense_share.cancelled",
              category: "TRANSACTION",
              priority: "NORMAL",
              sensitivity: "PRIVATE",
              title: "Partage de dépense annulé",
              body: "Le partage de dépense auquel vous participiez a été annulé.",
              locale: "fr-FR",
              countryCode: updated.countryCode,
              environment: updated.environment,
              idempotencyKey: `expense-share-cancelled:${updated.id}:${participant.id}`,
              source: "transfer-service",
              businessReference: updated.publicReference,
              correlationId: participant.id,
            },
            userId,
          );
        } catch {
          // Cancellation remains authoritative even if notification delivery fails.
        }
      }
    }
    return updated;
  }

  async remindExpenseShareParticipant(
    publicReference: string,
    participantId: string,
    userId: string,
  ) {
    const notifications = this.notifications;
    const policyService = this.expiryPolicy;
    if (notifications === undefined)
      throw new ConflictException("Reminder delivery is unavailable");
    if (policyService === undefined)
      throw new ServiceUnavailableException("Reminder policy unavailable");
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const now = new Date();
          const share = await database.expenseShare.findFirst({
            where: { publicReference, creatorUserId: userId, status: "OPEN" },
            include: { participants: { where: { id: participantId } } },
          });
          const participant = share?.participants[0];
          if (share === null || participant === undefined)
            throw new NotFoundException("Expense share participant not found");
          if (
            participant.status !== "PENDING" ||
            participant.userId === null ||
            participant.paymentRequestPublicReference === null
          )
            throw new ConflictException("Participant is not eligible for a reminder");
          const paymentRequest = await database.clientPaymentRequest.findFirst({
            where: {
              publicReference: participant.paymentRequestPublicReference,
              recipientUserId: participant.userId,
              requesterUserId: userId,
              status: "ACTIVE",
              expiresAt: { gt: now },
            },
            select: { expiresAt: true },
          });
          if (paymentRequest === null)
            throw new ConflictException("The linked payment request is no longer active");
          const policy = await policyService.read(database);
          if (policy.reminderLimit === 0)
            throw new ConflictException("Expense reminders are disabled");
          const cutoff = new Date(now.getTime() - policy.reminderCooldownHours * 3_600_000);
          const optedOut = await database.notificationPreference.count({
            where: { recipientUserId: participant.userId, category: "REMINDER", enabled: false },
          });
          if (optedOut >= notificationChannels.length)
            throw new ConflictException("Reminder is unavailable for this participant");
          if (
            participant.reminderCount >= policy.reminderLimit ||
            (participant.lastRemindedAt !== null && participant.lastRemindedAt > cutoff)
          )
            throw new ConflictException("Reminder limit or cooldown reached");
          const [updated] = await database.expenseShareParticipant.updateManyAndReturn({
            where: {
              id: participant.id,
              expenseShareId: share.id,
              status: "PENDING",
              reminderCount: participant.reminderCount,
              OR: [{ lastRemindedAt: null }, { lastRemindedAt: { lte: cutoff } }],
            },
            data: { reminderCount: { increment: 1 }, lastRemindedAt: now },
          });
          if (updated === undefined)
            throw new ConflictException("Reminder limit or cooldown reached");
          await notifications.createWithClient(
            database,
            {
              recipientUserId: participant.userId,
              type: "client.expense_share.reminder",
              category: "REMINDER",
              priority: "NORMAL",
              sensitivity: "PRIVATE",
              title: "Rappel de partage de dépense",
              body: `Votre participation de ${participant.amount.toString()} ${share.currencyCode} est toujours en attente.`,
              locale: "fr-FR",
              countryCode: share.countryCode,
              environment: share.environment,
              expiresAt: paymentRequest.expiresAt.toISOString(),
              idempotencyKey: `expense-share-reminder:${participant.id}:${String(updated.reminderCount)}`,
              source: "transfer-service",
              businessReference: share.publicReference,
              correlationId: participant.id,
              metadata: {
                kind: "EXPENSE_SHARE_REMINDER",
                paymentRequestPublicReference: participant.paymentRequestPublicReference,
              },
            },
            userId,
          );
          return updated;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (serializationError(error) || uniqueError(error))
        throw new ConflictException("Reminder could not be confirmed; refresh the expense share");
      throw error;
    }
  }

  private async confirmedRequestAcceptance(
    database: Prisma.TransactionClient,
    item: Prisma.ClientPaymentRequestGetPayload<{
      include: { acceptedPayment: { select: typeof acceptedRequestPaymentSelect } };
    }>,
    input: AcceptClientPaymentRequestDto,
    userId: string,
  ) {
    const payment = item.acceptedPayment;
    if (
      item.status !== "ACCEPTED" ||
      payment?.status !== "COMPLETED" ||
      payment.initiatedByUserId !== userId ||
      payment.payerWalletId !== input.payerWalletId ||
      payment.idempotencyKey !== `client-payment-request:${item.id}:${input.idempotencyKey}` ||
      (input.amount ?? item.amount?.toString()) !== payment.amount.toString()
    )
      return null;
    const audit = await database.clientPaymentRequestAudit.findFirst({
      where: {
        clientPaymentRequestId: item.id,
        actorUserId: userId,
        action: "client.payment_request.accept",
      },
      select: { details: true },
    });
    const evidence = audit?.details;
    if (
      typeof evidence !== "object" ||
      evidence === null ||
      Array.isArray(evidence) ||
      evidence.pricingRuleId !== input.pricingRuleId ||
      (input.expectedTotalDebit !== undefined && evidence.totalDebit !== input.expectedTotalDebit)
    )
      return null;
    return {
      ...this.serializeClientPaymentRequest({
        id: item.id,
        publicReference: item.publicReference,
        recipientHandle: item.recipientHandle,
        amount: item.amount,
        currencyCode: item.currencyCode,
        reason: item.reason,
        reference: item.reference,
        status: item.status,
        expiresAt: item.expiresAt,
        createdAt: item.createdAt,
        acceptedAt: item.acceptedAt,
        acceptedPaymentId: item.acceptedPaymentId,
      }),
      confirmation: paymentRequestConfirmation(payment, userId),
      receipt: paymentRequestReceipt(payment.transfer),
    };
  }

  async reconcileRequestAcceptance(
    publicReference: string,
    input: AcceptClientPaymentRequestDto,
    userId: string,
  ) {
    if (!/^cpr_[a-f0-9]{32}$/.test(publicReference) || input.expectedTotalDebit === undefined)
      return null;
    const item = await this.prisma.clientPaymentRequest.findFirst({
      where: {
        publicReference,
        status: "ACCEPTED",
        acceptedPayment: { is: { initiatedByUserId: userId, payerWalletId: input.payerWalletId } },
      },
      include: { acceptedPayment: { select: acceptedRequestPaymentSelect } },
    });
    if (item === null) return null;
    const confirmed = await this.confirmedRequestAcceptance(this.prisma, item, input, userId);
    return confirmed?.confirmation?.totalDebit === input.expectedTotalDebit ? confirmed : null;
  }

  async acceptClientPaymentRequestIdempotent(
    publicReference: string,
    input: AcceptClientPaymentRequestDto,
    userId: string,
    headerKey: unknown,
  ) {
    const key = requireIdempotencyKey(headerKey);
    if (key !== input.idempotencyKey)
      throw new ConflictException("Header and body idempotency keys must match");
    try {
      const response = await withSerializationRetry(() =>
        executeFinancialIdempotency(
          this.prisma,
          {
            userId,
            route: "POST /v1/transfers/payment-requests/:publicReference/accept",
            key,
            request: {
              publicReference,
              input: Object.fromEntries(
                Object.entries(input).filter(([, value]) => value !== undefined),
              ),
            },
          },
          async (database) => {
            const result = await this.acceptClientPaymentRequestWithClient(
              database,
              publicReference,
              input,
              userId,
            );
            if (result === null)
              return {
                status: 409,
                body: {
                  message: "Payment request has expired",
                  error: "Conflict",
                  statusCode: 409,
                },
              };
            return { status: 201, body: JSON.parse(JSON.stringify(result)) as Prisma.JsonValue };
          },
          "Serializable",
          true,
        ),
      );
      if (response.status === 409) throw new ConflictException(response.body);
      return response.body;
    } catch (error) {
      if (isSerializationConflict(error))
        throw new ConflictException("Payment request was modified concurrently; retry safely");
      throw error;
    }
  }

  async acceptClientPaymentRequest(
    publicReference: string,
    input: AcceptClientPaymentRequestDto,
    userId: string,
  ) {
    const result = await this.prisma.$transaction(
      (database) =>
        this.acceptClientPaymentRequestWithClient(database, publicReference, input, userId),
      { isolationLevel: "Serializable" },
    );
    if (result === null) throw new ConflictException("Payment request has expired");
    return result;
  }

  private async acceptClientPaymentRequestWithClient(
    database: Prisma.TransactionClient,
    publicReference: string,
    input: AcceptClientPaymentRequestDto,
    userId: string,
  ) {
    const item = await database.clientPaymentRequest.findUnique({
      where: { publicReference },
      include: {
        acceptedPayment: {
          select: acceptedRequestPaymentSelect,
        },
        requester: {
          select: {
            kycProfile: { select: { status: true, expiresAt: true } },
            profile: { select: { mansaIdentifier: true } },
            wallets: {
              select: {
                id: true,
                status: true,
                currencyCode: true,
                countryCode: true,
                environment: true,
              },
            },
          },
        },
      },
    });
    if (item === null) throw new NotFoundException("Payment request not found");
    if (item.status === "ACCEPTED") {
      const confirmed = await this.confirmedRequestAcceptance(database, item, input, userId);
      if (confirmed !== null) return confirmed;
      throw new ConflictException("Payment request is no longer active");
    }
    if (item.status !== "ACTIVE")
      throw new ConflictException("Payment request is no longer active");
    if (
      item.requesterUserId === userId ||
      (item.recipientUserId !== null && item.recipientUserId !== userId)
    )
      throw new ForbiddenException("This payment request is not addressed to you");
    if (item.reference?.startsWith("exp_") && item.idempotencyKey.startsWith("expense-share:")) {
      const share = await database.expenseShare.findFirst({
        where: {
          publicReference: item.reference,
          creatorUserId: item.requesterUserId,
          status: "OPEN",
        },
        select: { id: true },
      });
      if (share === null || !item.idempotencyKey.startsWith(`expense-share:${share.id}:`))
        throw new ConflictException("Expense share is no longer open");
    }
    const expire = async () => {
      await database.clientPaymentRequest.update({
        where: { id: item.id },
        data: { status: "EXPIRED" },
      });
      await database.clientPaymentRequestAudit.create({
        data: {
          clientPaymentRequestId: item.id,
          actorUserId: userId,
          action: "client.payment_request.expire",
        },
      });
      await database.expenseShareParticipant.updateMany({
        where: { paymentRequestPublicReference: item.publicReference, status: "PENDING" },
        data: { status: "EXPIRED" },
      });
      return null;
    };
    if (item.expiresAt <= new Date()) return expire();
    const payerKyc = await database.kycProfile.findUnique({ where: { userId } });
    if (!isKycEligible(payerKyc?.status, payerKyc?.expiresAt))
      throw new ForbiddenException("Payer KYC approval is required");
    if (!isKycEligible(item.requester.kycProfile?.status, item.requester.kycProfile?.expiresAt))
      throw new BadRequestException("Requester KYC approval is required");
    const amount = item.amount?.toString() ?? input.amount;
    if (amount === undefined)
      throw new BadRequestException("An amount is required for this payment request");
    if (
      item.amount !== null &&
      input.amount !== undefined &&
      input.amount !== item.amount.toString()
    )
      throw new BadRequestException("The requested amount cannot be changed");
    const pricing = await this.resolveInternalTransferPricing(database, {
      amount,
      currencyCode: item.currencyCode,
      countryCode: item.countryCode,
      environment: item.environment,
    });
    if (pricing.ruleId !== input.pricingRuleId)
      throw new ConflictException("Payment request pricing changed; review the updated quote");
    const totalDebit = (BigInt(amount) + pricing.totalFeeAmount).toString();
    if (input.expectedTotalDebit !== undefined && input.expectedTotalDebit !== totalDebit)
      throw new ConflictException("Payment request total changed; review the updated quote");
    const wallets = item.requester.wallets.filter(
      (wallet) =>
        wallet.currencyCode === item.currencyCode &&
        wallet.countryCode === item.countryCode &&
        wallet.environment === item.environment &&
        (wallet.status === "ACTIVE" || wallet.status === "LIMITED"),
    );
    if (wallets.length !== 1 || wallets[0] === undefined)
      throw new BadRequestException("A unique compatible requester wallet is required");
    const requesterHandle = item.requester.profile?.mansaIdentifier;
    if (requesterHandle === undefined)
      throw new ConflictException("Requester profile is unavailable");
    if (item.expiresAt <= new Date()) return expire();
    const payment = await this.payments.createInternalWithClient(
      database,
      {
        payerWalletId: input.payerWalletId,
        payeeWalletId: wallets[0].id,
        amount,
        currencyCode: item.currencyCode,
        countryCode: item.countryCode,
        environment: item.environment,
        idempotencyKey: `client-payment-request:${item.id}:${input.idempotencyKey}`,
        description: item.reason ?? `Demande d’argent ${item.publicReference}`,
        feeAmount: pricing.feeAmount.toString(),
        ...(pricing.feeAmount > 0n
          ? { feeRevenueLedgerAccountId: pricing.feeRevenueLedgerAccountId }
          : {}),
        taxAmount: pricing.taxAmount.toString(),
        ...(pricing.taxAmount === 0n || pricing.taxLedgerAccountId === null
          ? {}
          : { taxLedgerAccountId: pricing.taxLedgerAccountId }),
        commissionAmount: pricing.commissionAmount.toString(),
        ...(pricing.commissionAmount === 0n || pricing.commissionLedgerAccountId === null
          ? {}
          : { commissionLedgerAccountId: pricing.commissionLedgerAccountId }),
      },
      userId,
    );
    const receipt = await issueRequestTransferReceipt(database, payment, {
      requestId: item.id,
      payerUserId: userId,
      requesterUserId: item.requesterUserId,
      requesterHandle,
      payerWalletId: input.payerWalletId,
      amount,
      currencyCode: item.currencyCode,
      countryCode: item.countryCode,
      environment: item.environment,
      reason: item.reason,
      feeAmount: pricing.feeAmount,
      taxAmount: pricing.taxAmount,
    });
    const accepted = await database.clientPaymentRequest.update({
      where: { id: item.id },
      data: { status: "ACCEPTED", acceptedPaymentId: payment.id, acceptedAt: new Date() },
    });
    await database.clientPaymentRequestAudit.create({
      data: {
        clientPaymentRequestId: item.id,
        actorUserId: userId,
        action: "client.payment_request.accept",
        details: {
          paymentId: payment.id,
          pricingRuleId: pricing.ruleId,
          pricingRuleVersion: pricing.ruleVersion,
          totalDebit,
          receiptReference: receipt.reference,
        },
      },
    });
    const paidPart = await database.expenseShareParticipant.updateMany({
      where: { paymentRequestPublicReference: item.publicReference, userId },
      data: { status: "PAID" },
    });
    if (paidPart.count > 0) await this.notifyExpenseShareOutcome(database, item, "PAID", userId);
    else await this.notifyOrdinaryRequestOutcome(database, item, "ACCEPTED", userId);
    const linkedParticipant = await database.expenseShareParticipant.findFirst({
      where: { paymentRequestPublicReference: item.publicReference, userId },
      select: { expenseShareId: true },
    });
    if (linkedParticipant !== null) {
      const remaining = await database.expenseShareParticipant.count({
        where: { expenseShareId: linkedParticipant.expenseShareId, status: { not: "PAID" } },
      });
      if (remaining === 0) {
        await database.expenseShare.updateMany({
          where: { id: linkedParticipant.expenseShareId, status: "OPEN" },
          data: { status: "CLOSED" },
        });
      }
    }
    return {
      ...this.serializeClientPaymentRequest(accepted),
      confirmation: paymentRequestConfirmation(payment, userId),
      receipt,
    };
  }

  async declineClientPaymentRequest(publicReference: string, userId: string) {
    return this.transitionClientPaymentRequest(publicReference, userId, "DECLINED");
  }

  cancelClientPaymentRequest(publicReference: string, userId: string) {
    return this.transitionClientPaymentRequest(publicReference, userId, "CANCELLED");
  }

  async readTerminalPaymentRequest(publicReference: string, userId: string) {
    if (!/^cpr_[a-f0-9]{32}$/.test(publicReference)) return null;
    return this.prisma.clientPaymentRequest.findFirst({
      where: {
        publicReference,
        recipientUserId: userId,
        acceptedPaymentId: null,
        status: { in: ["EXPIRED", "CANCELLED", "DECLINED"] },
      },
      select: { publicReference: true, status: true },
    });
  }

  async listClientPaymentRequests(userId: string, reference?: unknown) {
    if (
      reference !== undefined &&
      (typeof reference !== "string" || !/^cpr_[a-f0-9]{32}$/u.test(reference))
    )
      throw new BadRequestException("Invalid payment request reference");
    const items = await this.prisma.clientPaymentRequest.findMany({
      where: {
        ...(reference === undefined ? {} : { publicReference: reference }),
        OR: [
          { requesterUserId: userId },
          { recipientUserId: userId },
          {
            recipientUserId: null,
            status: "ACCEPTED",
            acceptedPayment: { is: { initiatedByUserId: userId } },
          },
        ],
      },
      include: {
        acceptedPayment: { select: acceptedRequestPaymentSelect },
        requester: {
          select: { profile: { select: { firstName: true, mansaIdentifier: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
      take: reference === undefined ? 100 : 1,
    });
    return items.map(({ acceptedPayment, ...item }) => ({
      ...this.serializeClientPaymentRequest(item),
      audience: item.requesterUserId === userId ? "SENT" : "RECEIVED",
      requester: item.requester.profile,
      confirmation:
        item.status === "ACCEPTED" ? paymentRequestConfirmation(acceptedPayment, userId) : null,
      receipt: item.status === "ACCEPTED" ? paymentRequestReceipt(acceptedPayment?.transfer) : null,
    }));
  }

  private async transitionClientPaymentRequest(
    publicReference: string,
    userId: string,
    status: "DECLINED" | "CANCELLED",
  ) {
    const updated = await this.prisma.$transaction(async (database) => {
      const owner =
        status === "DECLINED" ? { recipientUserId: userId } : { requesterUserId: userId };
      const item = await database.clientPaymentRequest.findFirst({
        where: { publicReference, ...owner },
        select: { id: true, status: true, expiresAt: true },
      });
      if (item === null) throw new NotFoundException("Payment request not found");
      if (item.status !== "ACTIVE")
        throw new ConflictException("Payment request is no longer active");
      const now = new Date();
      const expired = item.expiresAt <= now;
      const transition = expired ? "EXPIRED" : status;
      const [saved] = await database.clientPaymentRequest.updateManyAndReturn({
        where: {
          id: item.id,
          ...owner,
          status: "ACTIVE",
          expiresAt: expired ? { lte: now } : { gt: now },
        },
        data: {
          status: transition,
          ...(transition === "CANCELLED" ? { cancelledAt: now } : {}),
          ...(transition === "DECLINED" ? { declinedAt: now } : {}),
        },
      });
      if (saved === undefined) throw new ConflictException("Payment request is no longer active");
      await database.clientPaymentRequestAudit.create({
        data: {
          clientPaymentRequestId: item.id,
          actorUserId: userId,
          action: expired
            ? "client.payment_request.expire"
            : status === "DECLINED"
              ? "client.payment_request.decline"
              : "client.payment_request.cancel",
        },
      });
      const updatedPart = await database.expenseShareParticipant.updateMany({
        where: { paymentRequestPublicReference: publicReference, status: "PENDING" },
        data: { status: transition },
      });
      if (updatedPart.count > 0 && transition !== "EXPIRED")
        await this.notifyExpenseShareOutcome(database, saved, transition, userId);
      else if (updatedPart.count === 0 && transition !== "EXPIRED")
        await this.notifyOrdinaryRequestOutcome(database, saved, transition, userId);
      return saved;
    });
    if (updated.status === "EXPIRED") throw new ConflictException("Payment request has expired");
    return this.serializeClientPaymentRequest(updated);
  }

  private async notifyOrdinaryRequestOutcome(
    database: Prisma.TransactionClient,
    item: Pick<
      Prisma.ClientPaymentRequestGetPayload<object>,
      | "id"
      | "publicReference"
      | "reference"
      | "requesterUserId"
      | "recipientUserId"
      | "countryCode"
      | "environment"
    >,
    status: "ACCEPTED" | "DECLINED" | "CANCELLED",
    actorUserId: string,
  ) {
    if (this.notifications === undefined || /^exp_[a-f0-9]{32}$/u.test(item.reference ?? ""))
      return;
    const recipientUserId = status === "CANCELLED" ? item.recipientUserId : item.requesterUserId;
    if (recipientUserId === null || recipientUserId === actorUserId) return;
    const label = status === "ACCEPTED" ? "réglée" : status === "DECLINED" ? "refusée" : "annulée";
    await this.notifications.createWithClient(
      database,
      {
        recipientUserId,
        type: `client.payment_request.${status.toLowerCase()}`,
        category: "TRANSACTION",
        priority: "NORMAL",
        sensitivity: "PRIVATE",
        title: `Demande d’argent ${label}`,
        body: "Consultez le statut de la demande dans Mansa.",
        locale: "fr-FR",
        countryCode: item.countryCode,
        environment: item.environment,
        idempotencyKey: `client-payment-request-outcome:${item.id}:${status}`,
        source: "transfer-service",
        businessReference: item.publicReference,
        correlationId: item.id,
      },
      actorUserId,
    );
  }

  private async notifyExpenseShareOutcome(
    database: Prisma.TransactionClient,
    item: Pick<
      Prisma.ClientPaymentRequestGetPayload<object>,
      "id" | "reference" | "requesterUserId" | "recipientUserId" | "countryCode" | "environment"
    >,
    status: "PAID" | "DECLINED" | "CANCELLED",
    actorUserId: string,
  ) {
    const shareReference = item.reference;
    const recipientUserId = status === "CANCELLED" ? item.recipientUserId : item.requesterUserId;
    if (
      this.notifications === undefined ||
      recipientUserId === null ||
      shareReference === null ||
      !/^exp_[a-f0-9]{32}$/.test(shareReference)
    )
      return;
    const outcome = status === "PAID" ? "réglée" : status === "DECLINED" ? "refusée" : "annulée";
    await this.notifications.createWithClient(
      database,
      {
        recipientUserId,
        type: `client.expense_share.${status.toLowerCase()}`,
        category: "TRANSACTION",
        priority: "NORMAL",
        sensitivity: "PRIVATE",
        title: `Part de dépense ${outcome}`,
        body: "Retrouvez la mise à jour dans Activité.",
        locale: "fr-FR",
        countryCode: item.countryCode,
        environment: item.environment,
        idempotencyKey: `expense-share-outcome:${item.id}:${status}`,
        source: "transfer-service",
        businessReference: shareReference,
        correlationId: item.id,
      },
      actorUserId,
    );
  }

  private resolveClientPaymentRequestIdempotency<
    T extends { requesterUserId: string; requestHash: string; amount: bigint | null },
  >(item: T, hash: string, userId: string) {
    if (item.requesterUserId !== userId) throw new NotFoundException("Payment request not found");
    if (item.requestHash !== hash)
      throw new ConflictException("Idempotency key was already used with another request");
    return this.serializeClientPaymentRequest(item);
  }

  private serializeClientPaymentRequest<
    T extends { amount: bigint | null; expiresAt?: Date; status?: string },
  >(item: T) {
    const status =
      item.status === "ACTIVE" && item.expiresAt !== undefined && item.expiresAt <= new Date()
        ? "EXPIRED"
        : item.status;
    return {
      ...item,
      ...(status === undefined ? {} : { status }),
      amount: item.amount?.toString() ?? null,
    };
  }

  listSelf(userId: string) {
    return this.prisma.transfer
      .findMany({ where: { initiatedByUserId: userId }, orderBy: { createdAt: "desc" }, take: 100 })
      .then((items) => items.map((item) => this.serialize(item)));
  }
  listAll() {
    return this.prisma.transfer
      .findMany({ orderBy: { createdAt: "desc" }, take: 100 })
      .then((items) => items.map((item) => this.serialize(item)));
  }
  listAudit() {
    return this.prisma.transferAudit.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }
  async getSelf(id: string, userId: string) {
    const item = await this.prisma.transfer.findFirst({
      where: { id, initiatedByUserId: userId },
      include: { receipt: { select: transferReceiptLinkSelect } },
    });
    if (item === null) throw new NotFoundException("Transfer not found");
    return this.serializeTransferResult(item);
  }
  listSelfReceipts(userId: string) {
    return this.prisma.transferReceipt
      .findMany({
        where: { OR: [{ senderUserId: userId }, { recipientUserId: userId }] },
        include: {
          transfer: {
            select: {
              publicReference: true,
              status: true,
              completedAt: true,
              message: true,
            },
          },
          sender: { select: { profile: { select: { firstName: true, lastName: true } } } },
          recipient: {
            select: {
              profile: { select: { firstName: true, lastName: true, mansaIdentifier: true } },
            },
          },
        },
        orderBy: { issuedAt: "desc" },
        take: 100,
      })
      .then((receipts) => receipts.map((receipt) => serializeTransferReceipt(receipt)));
  }
  async getSelfReceipt(receiptId: string, userId: string) {
    const receipt = await this.prisma.transferReceipt.findFirst({
      where: { id: receiptId, OR: [{ senderUserId: userId }, { recipientUserId: userId }] },
      include: {
        transfer: {
          select: {
            publicReference: true,
            status: true,
            completedAt: true,
            message: true,
          },
        },
        sender: { select: { profile: { select: { firstName: true, lastName: true } } } },
        recipient: {
          select: {
            profile: { select: { firstName: true, lastName: true, mansaIdentifier: true } },
          },
        },
      },
    });
    if (receipt === null) throw new NotFoundException("Transfer receipt not found");
    return serializeTransferReceipt(receipt);
  }
  async verifyReceipt(verificationCode: string) {
    if (!isTransferReceiptVerificationCode(verificationCode))
      throw new NotFoundException("Transfer receipt not found");
    const receipt = await this.prisma.transferReceipt.findUnique({
      where: { verificationCode },
      include: {
        transfer: {
          select: {
            publicReference: true,
            status: true,
            completedAt: true,
            message: true,
          },
        },
        sender: { select: { profile: { select: { firstName: true, lastName: true } } } },
        recipient: {
          select: {
            profile: { select: { firstName: true, lastName: true, mansaIdentifier: true } },
          },
        },
      },
    });
    if (receipt === null) throw new NotFoundException("Transfer receipt not found");
    return serializePublicTransferReceipt(receipt);
  }
  async getAdminTransfer(reference: string) {
    const transfer = await this.prisma.transfer.findFirst({
      where: { OR: [{ id: reference }, { publicReference: reference }] },
      select: {
        id: true,
        publicReference: true,
        type: true,
        status: true,
        recipientHandle: true,
        amount: true,
        currencyCode: true,
        countryCode: true,
        environment: true,
        message: true,
        completedAt: true,
        failureCode: true,
        createdAt: true,
        updatedAt: true,
        senderWallet: { select: { publicReference: true } },
        recipientUser: {
          select: {
            profile: { select: { mansaIdentifier: true, username: true, firstName: true } },
          },
        },
        payment: {
          select: {
            publicReference: true,
            status: true,
            amount: true,
            feeAmount: true,
            currencyCode: true,
            completedAt: true,
            failureCode: true,
            ledgerTransaction: {
              select: {
                id: true,
                businessReference: true,
                status: true,
                currencyCode: true,
                postedAt: true,
                entries: {
                  select: {
                    direction: true,
                    amount: true,
                    currencyCode: true,
                    sequence: true,
                    status: true,
                    label: true,
                    reference: true,
                  },
                  orderBy: { sequence: "asc" },
                },
              },
            },
          },
        },
        receipt: {
          select: {
            publicReference: true,
            status: true,
            totalAmount: true,
            currencyCode: true,
            issuedAt: true,
          },
        },
        reviewedTransfer: {
          select: { publicReference: true, status: true, createdAt: true },
        },
        reviewReplacement: {
          select: { publicReference: true, status: true, createdAt: true },
        },
        auditEntries: {
          select: { action: true, details: true, createdAt: true, actorUserId: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (transfer === null) throw new NotFoundException("Transfer not found");
    const notifications = await this.prisma.notification.findMany({
      where: { correlationId: transfer.id, category: "TRANSACTION" },
      select: { type: true, status: true, createdAt: true, recipientUserId: true },
      orderBy: { createdAt: "asc" },
      take: 20,
    });
    return { ...this.serializeAdminTransfer(transfer), notifications };
  }
  private findIdempotent(environment: string, initiatedByUserId: string, idempotencyKey: string) {
    return this.prisma.transfer.findUnique({
      where: {
        environment_initiatedByUserId_idempotencyKey: {
          environment,
          initiatedByUserId,
          idempotencyKey,
        },
      },
      include: { receipt: { select: transferReceiptLinkSelect } },
    });
  }
  private resolveIdempotent<
    T extends {
      requestHash: string;
      amount: bigint;
      initiatedByUserId: string;
      status: string;
      receipt: TransferReceiptLink | null;
    },
  >(transfer: T, hash: string, userId: string) {
    if (transfer.initiatedByUserId !== userId) throw new NotFoundException("Transfer not found");
    if (transfer.requestHash !== hash)
      throw new ConflictException("Idempotency key was already used with another request");
    return this.serializeTransferResult(transfer);
  }
  private serializeTransferResult<
    T extends { amount: bigint; status: string; receipt: TransferReceiptLink | null },
  >({ receipt, ...transfer }: T) {
    return {
      ...this.serialize(transfer),
      ...(transfer.status === "COMPLETED" && receipt?.status === "ISSUED"
        ? { receiptId: receipt.id, receiptReference: receipt.publicReference }
        : {}),
    };
  }
  private serialize<T extends { amount: bigint }>(transfer: T) {
    return { ...transfer, amount: transfer.amount.toString() };
  }
  private serializeAdminTransfer<
    T extends {
      amount: bigint;
      payment: {
        amount: bigint;
        feeAmount: bigint;
        ledgerTransaction: { entries: { amount: bigint }[] } | null;
      } | null;
      receipt: { totalAmount: bigint } | null;
    },
  >(transfer: T) {
    return {
      ...transfer,
      amount: transfer.amount.toString(),
      payment:
        transfer.payment === null
          ? null
          : {
              ...transfer.payment,
              amount: transfer.payment.amount.toString(),
              feeAmount: transfer.payment.feeAmount.toString(),
              ledgerTransaction:
                transfer.payment.ledgerTransaction === null
                  ? null
                  : {
                      ...transfer.payment.ledgerTransaction,
                      entries: transfer.payment.ledgerTransaction.entries.map((entry) => ({
                        ...entry,
                        amount: entry.amount.toString(),
                      })),
                    },
            },
      receipt:
        transfer.receipt === null
          ? null
          : { ...transfer.receipt, totalAmount: transfer.receipt.totalAmount.toString() },
    };
  }
}
