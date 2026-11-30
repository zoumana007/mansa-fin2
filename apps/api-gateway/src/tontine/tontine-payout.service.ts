import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import { Prisma } from "../generated/prisma/client.js";
import { LedgerService } from "../ledger/ledger.service.js";
import { isPostedLedgerResult } from "../ledger/ledger-policy.js";
import {
  hasSufficientExactLedgerBalance,
  ledgerBalanceSum,
  wholeLedgerBalance,
} from "../ledger/ledger-balance.js";
import { NotificationService } from "../notification/notification.service.js";
import { beneficiaryRoundSelect, contributionEvidenceSelect } from "./tontine.service.js";
import { assessTontineBeneficiaries } from "./tontine-beneficiary-policy.js";
import { assessReplacementContributions } from "./tontine-replacement-assessment.js";
import {
  calculateTontinePayout,
  calculatePrecisionTontinePayout,
  calculateExactTontineEntitlements,
  payoutSnapshotHash,
} from "./tontine-payout-policy.js";
import { assertExactMinorBalanced, exactMinorAmount } from "../ledger/exact-minor-amount.js";
import { encodeExactLedgerMagnitude } from "../ledger/exact-ledger-precision.js";
import { parseTontineReceipt, renderTontineReceiptPdf } from "./tontine-receipt-pdf.js";
import { assessTontineFundProtection } from "./tontine-fund-protection.js";
import { readTontineRefundCommitments } from "./tontine-refund-commitment-reader.js";
import { TONTINE_REFUND_FORMULA } from "./tontine-refund-formula.js";
import {
  tontinePayoutLedgerEntries,
  assertTontinePayoutPosting,
} from "./tontine-payout-ledger-entries.js";
import { allocateTontineNet, tontineAllocationReceiptProof } from "./tontine-allocation.js";

const roundSelect = {
  id: true,
  roundNumber: true,
  dueAt: true,
  payoutStatus: true,
  expectedGrossAmount: true,
  confirmedGrossAmount: true,
  ...beneficiaryRoundSelect,
  contributions: {
    orderBy: { publicReference: "asc" as const },
    select: contributionEvidenceSelect,
  },
  tontine: {
    select: {
      id: true,
      publicReference: true,
      creatorUserId: true,
      status: true,
      countryCode: true,
      currencyCode: true,
      environment: true,
      collectionLedgerAccountId: true,
      termsVersion: true,
      ruleVersions: {
        orderBy: { version: "desc" as const },
        take: 1,
        select: { id: true, version: true, payoutPolicyRef: true },
      },
    },
  },
} as const;
type Round = Prisma.TontineRoundGetPayload<{ select: typeof roundSelect }>;
export interface Snapshot {
  version: 1 | 2 | 3;
  evidenceHash: string;
  pricingRuleId: string;
  pricingVersion: number;
  amounts: Omit<ReturnType<typeof calculateTontinePayout>, "allocations"> & {
    allocations: (ReturnType<typeof calculateTontinePayout>["allocations"][number] & {
      fractionalAtoms?: number;
    })[];
  };
  feeAccountId: string;
  commissionAccountId: string | null;
  taxAccountId: string | null;
}

@Injectable()
export class TontinePayoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationService,
  ) {}

  private async transaction<T>(
    operation: (database: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return withSerializationRetry(() =>
      this.prisma.$transaction(operation, { isolationLevel: "Serializable" }),
    );
  }
  private round(
    database: Prisma.TransactionClient,
    reference: string,
    number: number,
    creator?: string,
  ) {
    if (!Number.isInteger(number) || number < 1)
      throw new BadRequestException("Invalid round number");
    return database.tontineRound.findFirst({
      where: {
        roundNumber: number,
        tontine: {
          publicReference: reference,
          ...(creator === undefined ? {} : { creatorUserId: creator }),
        },
      },
      select: roundSelect,
    });
  }
  private async audit(
    database: Prisma.TransactionClient,
    round: Round,
    actor: string,
    action: string,
    details: Prisma.InputJsonObject,
  ) {
    await database.tontineAudit.create({
      data: { tontineId: round.tontine.id, actorUserId: actor, action, details },
    });
  }
  private async eligiblePosition(database: Prisma.TransactionClient, round: Round, now: Date) {
    const context = round.tontine;
    if (
      context.status !== "ACTIVE" ||
      round.dueAt > now ||
      context.collectionLedgerAccountId === null ||
      round.expectedGrossAmount <= 0n ||
      round.confirmedGrossAmount !== round.expectedGrossAmount
    )
      throw new ConflictException("Distribution context is not eligible");
    const beneficiaries = assessTontineBeneficiaries(round, now);
    if (!beneficiaries.allocationValid || !beneficiaries.kycEligible)
      throw new ConflictException("Distribution beneficiaries are not eligible");
    const members =
      round.beneficiaryParticipationShare === null
        ? round.beneficiaryMember === null
          ? []
          : [round.beneficiaryMember]
        : round.beneficiaryParticipationShare.holders.map((item) => item.member);
    const userIds = members.map((item) => item.userId);
    const users = await database.user.findMany({
      where: {
        id: { in: userIds },
        status: "ACTIVE",
        kycProfile: {
          status: "APPROVED",
          countryCode: context.countryCode,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      },
      select: { id: true },
    });
    if (users.length !== userIds.length)
      throw new ConflictException("Distribution beneficiary account or KYC is unavailable");
    const [disputes, incidents] = await Promise.all([
      database.tontineDispute.count({
        where: { tontineId: context.id, status: { not: "RESOLVED" } },
      }),
      database.tontineMemberIncident.count({
        where: {
          tontineId: context.id,
          memberId: { in: members.map((item) => item.id) },
          status: { not: "REJECTED" },
        },
      }),
    ]);
    if (disputes > 0 || incidents > 0)
      throw new ConflictException("Distribution requires dispute or incident resolution");
    const ledgerIds = round.contributions.flatMap((item) =>
      item.ledgerTransactionId === null ? [] : [item.ledgerTransactionId],
    );
    const postings = await database.ledgerTransaction.findMany({
      where: { id: { in: ledgerIds } },
      select: {
        id: true,
        status: true,
        type: true,
        businessReference: true,
        currencyCode: true,
        countryCode: true,
        environment: true,
        entries: {
          select: {
            accountId: true,
            direction: true,
            amount: true,
            status: true,
            currencyCode: true,
          },
        },
      },
    });
    const evidence = assessReplacementContributions(round.contributions, postings, context, now);
    if (
      !evidence.allContributionsConfirmed ||
      !evidence.contributionsLedgerVerified ||
      round.contributions.reduce((sum, item) => sum + item.amountBase, 0n) !==
        round.expectedGrossAmount
    )
      throw new ConflictException("Distribution collection evidence is invalid");
    const recipients = [];
    for (const member of [...members].sort((left, right) => left.id.localeCompare(right.id))) {
      const wallets = await database.wallet.findMany({
        where: {
          ownerUserId: member.userId,
          type: "MAIN",
          status: "ACTIVE",
          currencyCode: context.currencyCode,
          countryCode: context.countryCode,
          environment: context.environment,
          ledgerAccount: {
            status: "ACTIVE",
            normalBalance: "CREDIT",
            currencyCode: context.currencyCode,
            countryCode: context.countryCode,
            environment: context.environment,
          },
        },
        select: { id: true, ledgerAccountId: true },
        take: 2,
      });
      if (
        wallets.length !== 1 ||
        wallets[0] === undefined ||
        wallets[0].ledgerAccountId === context.collectionLedgerAccountId
      )
        throw new ConflictException("Distribution requires a unique active recipient wallet");
      const allocation =
        round.beneficiaryParticipationShare?.holders.find((item) => item.member.id === member.id)
          ?.allocationBps ?? 10_000;
      recipients.push({
        memberId: member.id,
        userId: member.userId,
        walletId: wallets[0].id,
        accountId: wallets[0].ledgerAccountId,
        allocationBps: allocation,
      });
    }
    const rule = context.ruleVersions[0];
    if (rule?.payoutPolicyRef === null || rule?.payoutPolicyRef === undefined)
      throw new ConflictException("Distribution pricing must be configured in Control");
    const evidenceHash = payoutSnapshotHash({
      roundId: round.id,
      dueAt: round.dueAt.toISOString(),
      gross: round.expectedGrossAmount.toString(),
      collection: context.collectionLedgerAccountId,
      termsVersion: context.termsVersion,
      ruleId: rule.id,
      ruleVersion: rule.version,
      pricingRuleId: rule.payoutPolicyRef,
      beneficiaries: recipients,
      contributions: round.contributions.map((item) => ({
        reference: item.publicReference,
        ledger: item.ledgerTransactionId,
        amount: item.amountBase.toString(),
        charged: item.amountDue.toString(),
      })),
    });
    return { recipients, evidenceHash, pricingRuleId: rule.payoutPolicyRef };
  }
  private async pricing(
    database: Prisma.TransactionClient,
    round: { tontine: Pick<Round["tontine"], "countryCode" | "currencyCode" | "environment"> },
    id: string,
    now: Date,
  ) {
    const rule = await database.payPricingRule.findUnique({
      where: { id },
      include: {
        operatingContext: {
          include: {
            methodCapabilities: { where: { method: "MANSA_INTERNAL_TRANSFER" } },
            transferPricingLedgerBinding: true,
          },
        },
      },
    });
    if (rule === null) throw new ConflictException("Distribution pricing rule is unavailable");
    const context = rule.operatingContext;
    const capability = context.methodCapabilities[0];
    if (
      rule.status !== "ACTIVE" ||
      rule.method !== "MANSA_INTERNAL_TRANSFER" ||
      rule.environment !== round.tontine.environment ||
      rule.effectiveFrom > now ||
      (rule.effectiveTo !== null && rule.effectiveTo <= now) ||
      context.status !== "ACTIVE" ||
      context.effectiveFrom > now ||
      (context.effectiveTo !== null && context.effectiveTo <= now) ||
      context.currencyCode !== round.tontine.currencyCode ||
      context.countryCode !== round.tontine.countryCode ||
      context.environment !== round.tontine.environment ||
      !context.allowedPaymentMethods.includes("MANSA_INTERNAL_TRANSFER") ||
      capability === undefined ||
      !capability.enabled ||
      !capability.countryReady ||
      !capability.legalReady ||
      !capability.complianceReady ||
      !capability.riskReady ||
      !capability.pricingReady ||
      !capability.providerReady ||
      context.transferPricingLedgerBinding === null
    )
      throw new ConflictException("Distribution pricing context is not ready");
    return { rule, binding: context.transferPricingLedgerBinding };
  }
  async configurePricing(actor: string, reference: string, pricingRuleId: string, note: string) {
    if (note.trim().length < 3)
      throw new BadRequestException("A pricing configuration reason is required");
    return this.transaction(async (database) => {
      const group = await database.tontine.findFirst({
        where: { publicReference: reference },
        select: {
          id: true,
          currencyCode: true,
          countryCode: true,
          environment: true,
          status: true,
          ruleVersions: {
            orderBy: { version: "desc" },
            take: 1,
            select: { id: true, payoutPolicyRef: true },
          },
        },
      });
      if (group?.ruleVersions[0] === undefined)
        throw new ConflictException("Tontine rules are unavailable");
      await this.pricing(database, { tontine: group }, pricingRuleId, new Date());
      if (group.ruleVersions[0].payoutPolicyRef !== null) {
        if (group.ruleVersions[0].payoutPolicyRef === pricingRuleId) return { pricingRuleId };
        throw new ConflictException("Configured payout pricing requires a new rule version");
      }
      if (!["DRAFT", "READY_TO_START"].includes(group.status))
        throw new ConflictException(
          "Initial distribution pricing must be configured before activation",
        );
      const claimed = await database.tontineRuleVersion.updateMany({
        where: { id: group.ruleVersions[0].id, payoutPolicyRef: null },
        data: { payoutPolicyRef: pricingRuleId },
      });
      if (claimed.count !== 1)
        throw new ConflictException("Payout pricing configuration changed concurrently");
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.payout.pricing_configured",
          details: { pricingRuleId, reason: note.trim() },
        },
      });
      return { pricingRuleId };
    });
  }
  async refundMode(reference: string, countryCode: string, environment: string) {
    if (!/^[A-Z]{2}$/.test(countryCode) || !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(environment))
      throw new BadRequestException("Invalid refund configuration context");
    const group = await this.prisma.tontine.findFirst({
      where: { publicReference: reference, countryCode, environment },
      select: { governancePolicy: true },
    });
    if (group === null) throw new UnauthorizedException("Refund configuration is unavailable");
    const policy = group.governancePolicy;
    if (policy !== null && (typeof policy !== "object" || Array.isArray(policy)))
      throw new ConflictException("Tontine governance policy is invalid");
    const selection = policy?.refundOperations;
    let mode: "MANUAL" | "AUTOMATIC" = "MANUAL";
    let formula: typeof TONTINE_REFUND_FORMULA | null = null;
    let automaticExecutionEnabled = false;
    if (selection !== undefined) {
      if (
        typeof selection !== "object" ||
        selection === null ||
        Array.isArray(selection) ||
        selection.version !== 1 ||
        (selection.mode !== "MANUAL" && selection.mode !== "AUTOMATIC") ||
        typeof selection.automaticExecutionEnabled !== "boolean" ||
        (selection.mode === "MANUAL" && selection.automaticExecutionEnabled)
      )
        throw new ConflictException("Refund mode configuration is invalid");
      mode = selection.mode;
      automaticExecutionEnabled = selection.automaticExecutionEnabled;
      if (selection.formula !== undefined && selection.formula !== null) {
        if (
          mode !== "AUTOMATIC" ||
          payoutSnapshotHash(selection.formula) !== payoutSnapshotHash(TONTINE_REFUND_FORMULA)
        )
          throw new ConflictException("Refund formula configuration is invalid");
        formula = TONTINE_REFUND_FORMULA;
      }
    }
    if (automaticExecutionEnabled && formula === null)
      throw new ConflictException(
        "Refund mode configuration is invalid: automatic formula required",
      );
    return {
      version: 1,
      mode,
      automaticExecutionEnabled,
      readiness: automaticExecutionEnabled
        ? "AUTOMATIC_EXECUTION_CONFIGURED"
        : "REFUND_EXECUTION_NOT_IMPLEMENTED",
      requiresApprovedFormula: mode === "AUTOMATIC" && formula === null,
      formula,
    };
  }
  async refundAssessment(
    actor: string,
    reference: string,
    contributionReference: string,
    countryCode: string,
    environment: string,
  ) {
    return this.transaction((database) =>
      this.refundAssessmentWithClient(
        database,
        actor,
        reference,
        contributionReference,
        countryCode,
        environment,
      ),
    );
  }
  async refundAssessmentWithClient(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    contributionReference: string,
    countryCode: string,
    environment: string,
  ) {
    if (!/^[A-Z]{2}$/.test(countryCode) || !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(environment))
      throw new BadRequestException("Invalid refund assessment context");
    const contribution = await database.tontineContribution.findFirst({
      where: {
        publicReference: contributionReference,
        tontine: { publicReference: reference, countryCode, environment },
      },
      select: {
        ...contributionEvidenceSelect,
        memberId: true,
        round: { select: { roundNumber: true } },
        member: { select: { receivedTurnAt: true } },
        tontine: {
          select: {
            id: true,
            publicReference: true,
            currencyCode: true,
            countryCode: true,
            environment: true,
            collectionLedgerAccountId: true,
          },
        },
      },
    });
    if (contribution === null) throw new UnauthorizedException("Refund assessment is unavailable");
    if (contribution.status !== "CONFIRMED" || contribution.ledgerTransactionId === null)
      throw new ConflictException("Refund assessment requires a confirmed contribution");
    const postings = await database.ledgerTransaction.findMany({
      where: { id: contribution.ledgerTransactionId },
      select: {
        id: true,
        status: true,
        type: true,
        businessReference: true,
        currencyCode: true,
        countryCode: true,
        environment: true,
        entries: {
          select: {
            accountId: true,
            direction: true,
            amount: true,
            status: true,
            currencyCode: true,
          },
        },
      },
    });
    const evidence = assessReplacementContributions(
      [contribution],
      postings,
      contribution.tontine,
      new Date(),
    );
    if (!evidence.contributionsLedgerVerified || evidence.verifiedContributionCount !== 1)
      throw new ConflictException("Original contribution Ledger evidence is invalid");
    const collectionId = contribution.tontine.collectionLedgerAccountId;
    const account =
      collectionId === null
        ? null
        : await database.ledgerAccount.findFirst({
            where: {
              id: collectionId,
              ownerType: "TECHNICAL",
              ownerId: contribution.tontine.id,
              subtype: "TONTINE_COLLECTION",
              status: "ACTIVE",
              normalBalance: "CREDIT",
              countryCode,
              environment,
              currencyCode: contribution.tontine.currencyCode,
            },
            select: { id: true },
          });
    if (account === null) throw new ConflictException("Refund collection account is unavailable");
    const [rounds, totals] = await Promise.all([
      database.tontineRound.findMany({
        where: { tontineId: contribution.tontine.id },
        orderBy: { roundNumber: "asc" },
        take: 10_001,
        select: {
          roundNumber: true,
          payoutStatus: true,
          confirmedGrossAmount: true,
          expectedGrossAmount: true,
        },
      }),
      database.ledgerEntry.groupBy({
        by: ["direction"],
        where: { accountId: account.id, status: "POSTED" },
        _sum: ledgerBalanceSum,
      }),
    ]);
    let fundProtection: ReturnType<typeof assessTontineFundProtection>;
    try {
      const reconciled = await readTontineRefundCommitments(database, rounds, {
        tontineId: contribution.tontine.id,
        collectionAccountId: account.id,
        countryCode,
        environment,
        currencyCode: contribution.tontine.currencyCode,
      });
      fundProtection = assessTontineFundProtection(
        wholeLedgerBalance(totals),
        reconciled,
        contribution.round.roundNumber,
        contribution.amountBase,
      );
    } catch {
      throw new ConflictException("Refund funds require reconciliation");
    }
    const [disputes, incidents, priorRefunds] = await Promise.all([
      database.tontineDispute.count({
        where: { tontineId: contribution.tontine.id, status: { notIn: ["RESOLVED", "FINAL"] } },
      }),
      database.tontineMemberIncident.count({
        where: {
          tontineId: contribution.tontine.id,
          memberId: contribution.memberId,
          status: { not: "REJECTED" },
        },
      }),
      database.ledgerTransaction.count({
        where: {
          type: "TONTINE_REFUND",
          businessReference: contributionReference,
          countryCode,
          environment,
          currencyCode: contribution.tontine.currencyCode,
        },
      }),
    ]);
    const result = {
      contributionReference,
      tontineReference: reference,
      countryCode,
      environment,
      currencyCode: contribution.tontine.currencyCode,
      originalPaymentVerified: true,
      amounts: {
        principal: contribution.amountBase.toString(),
        charged: contribution.amountDue.toString(),
        feesAndTaxes: (contribution.amountDue - contribution.amountBase).toString(),
        authorizedRefundAmount: null,
      },
      hasReceivedTurn: contribution.member.receivedTurnAt !== null,
      checks: {
        unresolvedDisputes: disputes,
        memberIncidents: incidents,
        priorRefundTransactions: priorRefunds,
      },
      refundExecutionAvailable: false,
      requiresManualDecision: true,
      fundProtection,
      blockers: [
        "REFUND_EXECUTION_NOT_IMPLEMENTED",
        ...fundProtection.blockers,
        ...(disputes > 0 ? ["DISPUTE_REVIEW_REQUIRED"] : []),
        ...(incidents > 0 ? ["INCIDENT_OR_SUCCESSION_REVIEW_REQUIRED"] : []),
        ...(priorRefunds > 0 ? ["PRIOR_REFUND_RECONCILIATION_REQUIRED"] : []),
        ...(contribution.member.receivedTurnAt !== null
          ? ["BENEFIT_ALREADY_RECEIVED_REVIEW_REQUIRED"]
          : []),
      ],
    };
    await database.tontineAudit.create({
      data: {
        tontineId: contribution.tontine.id,
        actorUserId: actor,
        action: "tontine.refund.assessment_viewed",
        details: { contributionReference, countryCode, environment },
      },
    });
    return result;
  }
  async configureRefundMode(
    actor: string,
    reference: string,
    input: {
      mode: "MANUAL" | "AUTOMATIC";
      countryCode: string;
      environment: string;
      note: string;
      enableAutomaticExecution?: boolean;
    },
  ) {
    if (
      !["MANUAL", "AUTOMATIC"].includes(input.mode) ||
      !/^[A-Z]{2}$/.test(input.countryCode) ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(input.environment) ||
      typeof input.note !== "string" ||
      input.note.trim().length < 3 ||
      input.note.length > 500 ||
      (input.enableAutomaticExecution !== undefined &&
        typeof input.enableAutomaticExecution !== "boolean") ||
      (input.enableAutomaticExecution === true && input.mode !== "AUTOMATIC")
    )
      throw new BadRequestException("Invalid refund mode configuration");
    return this.transaction(async (database) => {
      const group = await database.tontine.findFirst({
        where: {
          publicReference: reference,
          countryCode: input.countryCode,
          environment: input.environment,
        },
        select: { id: true, status: true, governancePolicy: true },
      });
      if (group === null) throw new UnauthorizedException("Refund configuration is unavailable");
      if (
        group.status !== "DRAFT" ||
        (await database.tontineMember.count({
          where: { tontineId: group.id, termsAcceptedAt: { not: null } },
        })) !== 0
      )
        throw new ConflictException("Refund mode changes require unaccepted draft rules");
      const policy = group.governancePolicy;
      if (policy !== null && (typeof policy !== "object" || Array.isArray(policy)))
        throw new ConflictException("Tontine governance policy is invalid");
      const selection = {
        version: 1,
        mode: input.mode,
        automaticExecutionEnabled: input.enableAutomaticExecution === true,
        readiness:
          input.enableAutomaticExecution === true
            ? "AUTOMATIC_EXECUTION_CONFIGURED"
            : "REFUND_EXECUTION_NOT_IMPLEMENTED",
        requiresApprovedFormula: false,
        formula: input.mode === "AUTOMATIC" ? TONTINE_REFUND_FORMULA : null,
      };
      if (
        policy?.refundOperations !== undefined &&
        payoutSnapshotHash(policy.refundOperations) === payoutSnapshotHash(selection)
      )
        return selection;
      const changed = await database.tontine.updateMany({
        where: {
          id: group.id,
          status: "DRAFT",
          governancePolicy: { equals: policy ?? Prisma.DbNull },
        },
        data: { governancePolicy: { ...policy, refundOperations: selection } },
      });
      if (changed.count !== 1)
        throw new ConflictException("Refund configuration changed concurrently");
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.refund.mode_configured",
          details: {
            selection,
            reason: input.note.trim(),
            countryCode: input.countryCode,
            environment: input.environment,
          },
        },
      });
      return selection;
    });
  }
  /** Read-only quote in the caller's serializable transaction. Consent is checked by the replan service. */
  async reducedQuoteWithClient(
    database: Prisma.TransactionClient,
    reference: string,
    number: number,
    originalGross: bigint,
    remainingGross: bigint,
    version?: 1 | 2 | 3,
  ) {
    if (version === undefined || version === 3) {
      const journal = await database.ledgerJournal.findUnique({
        where: { code: "GENERAL" },
        select: { active: true, fractionalPostingEnabled: true },
      });
      const enabled = journal?.active === true && journal.fractionalPostingEnabled;
      if (version === 3 && !enabled)
        throw new ConflictException("Exact reduced journal is disabled");
      version ??= enabled ? 3 : 1;
    }
    const round = await this.round(database, reference, number);
    if (
      round?.expectedGrossAmount !== originalGross ||
      remainingGross <= 0n ||
      remainingGross >= originalGross ||
      ["PAID", "PROCESSING", "PARTIALLY_PAID", "REVERSED", "CANCELLED"].includes(round.payoutStatus)
    )
      throw new ConflictException("Reduced distribution source is unavailable");
    const now = new Date();
    const position = await this.eligiblePosition(database, round, now);
    const { rule, binding } = await this.pricing(database, round, position.pricingRuleId, now);
    let amounts: Snapshot["amounts"];
    try {
      amounts =
        version === 3
          ? calculatePrecisionTontinePayout(remainingGross, rule, position.recipients)
          : calculateTontinePayout(remainingGross, rule, position.recipients);
    } catch (error) {
      throw new ConflictException(
        error instanceof Error ? error.message : "Invalid reduced pricing",
      );
    }
    const snapshot: Snapshot = {
      version,
      evidenceHash: position.evidenceHash,
      pricingRuleId: rule.id,
      pricingVersion: rule.version,
      amounts,
      feeAccountId: binding.feeRevenueLedgerAccountId,
      commissionAccountId: binding.commissionLedgerAccountId,
      taxAccountId: binding.taxLedgerAccountId,
    };
    // This clone validates the new quote without changing the persisted historical round.
    this.assertAmounts(snapshot, position, { ...round, expectedGrossAmount: remainingGross });
    const original = await database.tontinePayout.findUnique({
      where: { roundId: round.id },
      select: { publicReference: true, snapshotHash: true, status: true },
    });
    if (
      original !== null &&
      ["PAID", "PROCESSING", "PARTIALLY_PAID", "REVERSED"].includes(original.status)
    )
      throw new ConflictException("Existing distribution requires financial resolution");
    return { roundId: round.id, snapshot, originalPayout: original };
  }
  /** Read-only entitlement calculation, not a preparation, credit, receipt or wallet balance. */
  async exactEntitlements(actor: string, reference: string, number: number) {
    return this.transaction(async (database) => {
      const round = await this.round(database, reference, number, actor);
      if (round === null)
        throw new UnauthorizedException("Exact entitlement preview is unavailable");
      if (
        ["PAID", "PROCESSING", "PARTIALLY_PAID", "REVERSED", "CANCELLED"].includes(
          round.payoutStatus,
        )
      )
        throw new ConflictException("A new entitlement preview cannot replace financial history");
      const now = new Date();
      const position = await this.eligiblePosition(database, round, now);
      const { rule } = await this.pricing(database, round, position.pricingRuleId, now);
      let amounts: ReturnType<typeof calculateExactTontineEntitlements>;
      try {
        amounts = calculateExactTontineEntitlements(
          round.expectedGrossAmount,
          rule,
          position.recipients,
        );
      } catch (error) {
        throw new ConflictException(
          error instanceof Error ? error.message : "Invalid exact entitlement calculation",
        );
      }
      assertExactMinorBalanced([
        {
          direction: "DEBIT",
          currencyCode: round.tontine.currencyCode,
          amount: exactMinorAmount(BigInt(amounts.net)),
        },
        ...amounts.allocations.map((item) => ({
          direction: "CREDIT" as const,
          currencyCode: round.tontine.currencyCode,
          amount: item.entitlement,
        })),
      ]);
      await this.audit(database, round, actor, "tontine.payout.exact_entitlements_viewed", {
        roundNumber: number,
        moneyMoved: false,
      });
      return {
        kind: "EXACT_ENTITLEMENT_PREVIEW" as const,
        version: 1,
        tontineReference: reference,
        roundNumber: number,
        currencyCode: round.tontine.currencyCode,
        moneyMoved: false,
        persistedCredit: false,
        executionAvailable: false,
        requiresPrecisionLedger: amounts.allocations.some(
          (item) => item.entitlement.denominator !== "1",
        ),
        amounts: {
          gross: amounts.gross,
          fee: amounts.fee,
          tax: amounts.tax,
          net: amounts.net,
          allocations: amounts.allocations.map((item) => ({
            memberId: item.memberId,
            allocationBps: item.allocationBps,
            entitlement: item.entitlement,
          })),
        },
      };
    });
  }
  async prepare(actor: string, reference: string, number: number) {
    return this.transaction(async (database) => {
      const round = await this.round(database, reference, number, actor);
      if (round === null)
        throw new UnauthorizedException("Distribution preparation is unavailable");
      const existing = await database.tontinePayout.findUnique({ where: { roundId: round.id } });
      if (existing !== null) return this.present(existing);
      if (round.payoutStatus !== "PENDING_REVIEW")
        throw new ConflictException("Distribution review must be requested first");
      const now = new Date();
      const position = await this.eligiblePosition(database, round, now);
      const { rule, binding } = await this.pricing(database, round, position.pricingRuleId, now);
      const journal = await database.ledgerJournal.findUnique({
        where: { code: "GENERAL" },
        select: { active: true, fractionalPostingEnabled: true },
      });
      const precision = journal?.active === true && journal.fractionalPostingEnabled;
      let amounts: Snapshot["amounts"];
      try {
        amounts = precision
          ? calculatePrecisionTontinePayout(round.expectedGrossAmount, rule, position.recipients)
          : calculateTontinePayout(round.expectedGrossAmount, rule, position.recipients);
      } catch (error) {
        throw new ConflictException(
          error instanceof Error ? error.message : "Invalid distribution calculation",
        );
      }
      if (
        (BigInt(amounts.tax) > 0n && binding.taxLedgerAccountId === null) ||
        (BigInt(amounts.commission) > 0n && binding.commissionLedgerAccountId === null)
      )
        throw new ConflictException("Distribution fee accounts are missing");
      const snapshot: Snapshot = {
        version: precision ? 3 : 1,
        evidenceHash: position.evidenceHash,
        pricingRuleId: rule.id,
        pricingVersion: rule.version,
        amounts,
        feeAccountId: binding.feeRevenueLedgerAccountId,
        commissionAccountId: binding.commissionLedgerAccountId,
        taxAccountId: binding.taxLedgerAccountId,
      };
      this.assertAmounts(snapshot, position, round);
      const payout = await database.tontinePayout.create({
        data: {
          publicReference: `tnpay_${randomUUID().replaceAll("-", "")}`,
          roundId: round.id,
          preparedByUserId: actor,
          snapshot: { ...snapshot },
          snapshotHash: payoutSnapshotHash(snapshot),
        },
      });
      await this.audit(database, round, actor, "tontine.payout.prepared", {
        payoutReference: payout.publicReference,
        snapshotHash: payout.snapshotHash,
      });
      return this.present(payout);
    });
  }
  private snapshot(payout: { snapshot: unknown; snapshotHash: string }): Snapshot {
    if (
      payoutSnapshotHash(payout.snapshot) !== payout.snapshotHash ||
      typeof payout.snapshot !== "object" ||
      payout.snapshot === null ||
      !("version" in payout.snapshot) ||
      (payout.snapshot.version !== 1 &&
        payout.snapshot.version !== 2 &&
        payout.snapshot.version !== 3)
    )
      throw new ConflictException("Distribution snapshot evidence is invalid");
    // Created only by prepare(), inaccessible to client input; hash is checked before every use.
    return payout.snapshot as Snapshot;
  }
  private present(payout: {
    publicReference: string;
    status: string;
    snapshot: unknown;
    snapshotHash: string;
    paidAt: Date | null;
    ledgerTransactionId: string | null;
  }) {
    const snapshot = this.snapshot(payout);
    return {
      publicReference: payout.publicReference,
      status: payout.status,
      paidAt: payout.paidAt,
      ledgerTransactionId: payout.ledgerTransactionId,
      ...(snapshot.version === 3 ? { allocationPolicy: "EXACT_FRACTIONAL_V1" as const } : {}),
      amounts: {
        gross: snapshot.amounts.gross,
        fee: snapshot.amounts.fee,
        tax: snapshot.amounts.tax,
        net: snapshot.amounts.net,
        allocations: snapshot.amounts.allocations.map((item) => ({
          memberId: item.memberId,
          allocationBps: item.allocationBps,
          amount: item.amount,
          ...(snapshot.version === 3 ? { fractionalAtoms: item.fractionalAtoms } : {}),
        })),
      },
    };
  }
  private assertAmounts(
    snapshot: Snapshot,
    position: Awaited<ReturnType<TontinePayoutService["eligiblePosition"]>>,
    round: Round,
  ) {
    try {
      const amounts = snapshot.amounts;
      if (
        ![amounts.gross, amounts.fee, amounts.tax, amounts.commission, amounts.net].every(
          (value) => typeof value === "string" && /^(0|[1-9]\d*)$/.test(value),
        )
      )
        throw new Error("Invalid amount encoding");
      const gross = BigInt(amounts.gross),
        fee = BigInt(amounts.fee),
        tax = BigInt(amounts.tax),
        commission = BigInt(amounts.commission),
        net = BigInt(amounts.net);
      if (
        gross !== round.expectedGrossAmount ||
        net <= 0n ||
        gross !== net + fee + tax ||
        commission > fee ||
        amounts.allocations.length !== position.recipients.length
      )
        throw new Error("Unbalanced payout snapshot");
      const expectedCredits =
        snapshot.version === 3
          ? position.recipients.map((item) =>
              encodeExactLedgerMagnitude(
                exactMinorAmount(net * BigInt(item.allocationBps), 10000n),
              ),
            )
          : allocateTontineNet(
              net,
              position.recipients.map((item) => item.allocationBps),
              false,
            ).map((amount) => ({ amount, fractionalAtoms: 0 }));
      for (const [index, recipient] of position.recipients.entries()) {
        const matches = amounts.allocations.filter((item) => item.memberId === recipient.memberId);
        const item = matches[0];
        const expected = expectedCredits[index];
        if (item === undefined || expected === undefined)
          throw new Error("Missing payout allocation");
        if (
          matches.length !== 1 ||
          item.userId !== recipient.userId ||
          item.walletId !== recipient.walletId ||
          item.accountId !== recipient.accountId ||
          item.allocationBps !== recipient.allocationBps ||
          !(snapshot.version === 3 ? /^(0|[1-9]\d*)$/ : /^[1-9]\d*$/).test(item.amount) ||
          item.amount !== expected.amount ||
          (snapshot.version === 3 ? item.fractionalAtoms : (item.fractionalAtoms ?? 0)) !==
            expected.fractionalAtoms ||
          amounts.allocations[index]?.memberId !== recipient.memberId
        )
          throw new Error("Changed payout allocation");
      }
      const feeAccounts = [
        fee > commission ? snapshot.feeAccountId : null,
        commission > 0n ? snapshot.commissionAccountId : null,
        tax > 0n ? snapshot.taxAccountId : null,
      ];
      if (
        (fee > commission && !snapshot.feeAccountId) ||
        (commission > 0n && !snapshot.commissionAccountId) ||
        (tax > 0n && !snapshot.taxAccountId) ||
        feeAccounts.some(
          (id) =>
            id !== null &&
            (id === round.tontine.collectionLedgerAccountId ||
              position.recipients.some((item) => item.accountId === id)),
        )
      )
        throw new Error("Invalid payout fee accounts");
    } catch (error) {
      throw new ConflictException(
        error instanceof Error ? error.message : "Invalid payout snapshot amounts",
      );
    }
  }
  async review(
    actor: string,
    reference: string,
    number: number,
    phase: "COMPLIANCE" | "FRAUD",
    approve: boolean,
    note: string,
  ) {
    if (!["COMPLIANCE", "FRAUD"].includes(phase) || typeof approve !== "boolean")
      throw new BadRequestException("Invalid distribution review decision");
    if (typeof note !== "string" || note.trim().length < 3 || note.length > 500)
      throw new BadRequestException("A distribution review reason is required");
    return this.transaction(async (database) => {
      const round = await this.round(database, reference, number);
      if (round === null) throw new ConflictException("Distribution round is unavailable");
      const payout = await database.tontinePayout.findUnique({ where: { roundId: round.id } });
      if (payout === null) throw new ConflictException("Distribution is not prepared");
      const snapshot = this.snapshot(payout);
      if (
        actor === round.tontine.creatorUserId ||
        actor === payout.preparedByUserId ||
        snapshot.amounts.allocations.some((item) => item.userId === actor) ||
        actor === (phase === "COMPLIANCE" ? payout.fraudReviewerId : payout.complianceReviewerId)
      )
        throw new UnauthorizedException("Distribution requires independent reviewers");
      const reviewer = await database.user.findFirst({
        where: { id: actor, status: "ACTIVE" },
        select: { id: true },
      });
      if (reviewer === null)
        throw new UnauthorizedException("Distribution reviewer account is unavailable");
      const own = phase === "COMPLIANCE" ? payout.complianceReviewerId : payout.fraudReviewerId;
      if (
        own === actor &&
        approve &&
        ["PENDING_REVIEW", "APPROVED", "PAID"].includes(payout.status)
      )
        return { publicReference: payout.publicReference, status: payout.status };
      if (
        payout.status !== "PENDING_REVIEW" ||
        round.payoutStatus !== "PENDING_REVIEW" ||
        own !== null ||
        (phase === "FRAUD" && payout.complianceReviewerId === null)
      )
        throw new ConflictException("Distribution review is no longer available");
      const position = await this.eligiblePosition(database, round, new Date());
      if (position.evidenceHash !== snapshot.evidenceHash)
        throw new ConflictException("Distribution position changed since preparation");
      if (approve) this.assertAmounts(snapshot, position, round);
      await this.pricing(database, round, snapshot.pricingRuleId, new Date());
      const status = !approve ? "BLOCKED" : phase === "FRAUD" ? "APPROVED" : "PENDING_REVIEW";
      const claimed = await database.tontinePayout.updateMany({
        where: {
          id: payout.id,
          status: "PENDING_REVIEW",
          snapshotHash: payout.snapshotHash,
          complianceReviewerId: payout.complianceReviewerId,
          fraudReviewerId: payout.fraudReviewerId,
        },
        data: {
          status,
          ...(phase === "COMPLIANCE"
            ? { complianceReviewerId: actor }
            : { fraudReviewerId: actor }),
        },
      });
      if (claimed.count !== 1)
        throw new ConflictException("Distribution review changed concurrently");
      if (status !== "PENDING_REVIEW") {
        const changed = await database.tontineRound.updateMany({
          where: { id: round.id, payoutStatus: "PENDING_REVIEW" },
          data: { payoutStatus: status },
        });
        if (changed.count !== 1)
          throw new ConflictException("Distribution round changed concurrently");
      }
      await this.audit(database, round, actor, "tontine.payout.reviewed", {
        payoutReference: payout.publicReference,
        snapshotHash: payout.snapshotHash,
        phase,
        approve,
        note: note.trim(),
      });
      return { publicReference: payout.publicReference, status };
    });
  }
  async execute(actor: string, reference: string, number: number) {
    return this.transaction(async (database) => {
      const round = await this.round(database, reference, number, actor);
      if (round === null) throw new UnauthorizedException("Distribution execution is unavailable");
      const payout = await database.tontinePayout.findUnique({ where: { roundId: round.id } });
      if (payout === null) throw new ConflictException("Distribution is not prepared");
      if (payout.status === "PAID") {
        if (
          payout.ledgerTransactionId === null ||
          payout.paidAt === null ||
          round.payoutStatus !== "PAID"
        )
          throw new ConflictException("Paid distribution evidence is incomplete");
        const snapshot = this.snapshot(payout);
        if (snapshot.version === 3) {
          const posting = await database.ledgerTransaction.findUnique({
            where: { id: payout.ledgerTransactionId },
            include: { entries: true },
          });
          if (posting === null || round.tontine.collectionLedgerAccountId === null)
            throw new ConflictException("Exact payout evidence is unavailable");
          try {
            assertTontinePayoutPosting(snapshot, round.tontine.collectionLedgerAccountId, posting, {
              reference: payout.publicReference,
              actor,
              paidAt: payout.paidAt,
              countryCode: round.tontine.countryCode,
              currencyCode: round.tontine.currencyCode,
              environment: round.tontine.environment,
            });
          } catch {
            throw new ConflictException("Exact payout evidence is invalid");
          }
        }
        return {
          publicReference: payout.publicReference,
          status: "PAID",
          paidAt: payout.paidAt,
          ledgerTransactionId: payout.ledgerTransactionId,
        };
      }
      if (
        payout.status !== "APPROVED" ||
        round.payoutStatus !== "APPROVED" ||
        payout.complianceReviewerId === null ||
        payout.fraudReviewerId === null ||
        payout.complianceReviewerId === payout.fraudReviewerId
      )
        throw new ConflictException("Distribution requires two independent approvals");
      const snapshot = this.snapshot(payout);
      const now = new Date();
      const position = await this.eligiblePosition(database, round, now);
      if (position.evidenceHash !== snapshot.evidenceHash)
        throw new ConflictException("Distribution position changed since approval");
      this.assertAmounts(snapshot, position, round);
      const reviewers = await database.user.count({
        where: {
          id: { in: [payout.complianceReviewerId, payout.fraudReviewerId] },
          status: "ACTIVE",
        },
      });
      if (
        reviewers !== 2 ||
        snapshot.amounts.allocations.some(
          (item) =>
            item.userId === payout.complianceReviewerId || item.userId === payout.fraudReviewerId,
        ) ||
        [payout.complianceReviewerId, payout.fraudReviewerId].includes(actor)
      )
        throw new ConflictException("Distribution reviewers are no longer independent or active");
      for (const [phase, reviewerId] of [
        ["COMPLIANCE", payout.complianceReviewerId],
        ["FRAUD", payout.fraudReviewerId],
      ] as const) {
        const evidence = await database.tontineAudit.findFirst({
          where: {
            tontineId: round.tontine.id,
            actorUserId: reviewerId,
            action: "tontine.payout.reviewed",
            AND: [
              { details: { path: ["payoutReference"], equals: payout.publicReference } },
              { details: { path: ["snapshotHash"], equals: payout.snapshotHash } },
              { details: { path: ["phase"], equals: phase } },
              { details: { path: ["approve"], equals: true } },
            ],
          },
          select: { id: true },
        });
        if (evidence === null)
          throw new ConflictException("Distribution approval evidence is missing");
      }
      await this.pricing(database, round, snapshot.pricingRuleId, now);
      const collectionId = round.tontine.collectionLedgerAccountId;
      if (collectionId === null)
        throw new ConflictException("Distribution collection account is unavailable");
      const collectionAccount = await database.ledgerAccount.findFirst({
        where: {
          id: collectionId,
          ownerType: "TECHNICAL",
          ownerId: round.tontine.id,
          subtype: "TONTINE_COLLECTION",
          status: "ACTIVE",
          normalBalance: "CREDIT",
          currencyCode: round.tontine.currencyCode,
          countryCode: round.tontine.countryCode,
          environment: round.tontine.environment,
        },
        select: { id: true },
      });
      if (collectionAccount === null)
        throw new ConflictException("Distribution collection account context is invalid");
      const totals = await database.ledgerEntry.groupBy({
        by: ["direction"],
        where: { accountId: collectionId, status: "POSTED" },
        _sum: ledgerBalanceSum,
      });
      if (!hasSufficientExactLedgerBalance(totals, BigInt(snapshot.amounts.gross)))
        throw new ConflictException("Insufficient collected funds for distribution");
      const committedRounds = await database.tontineRound.findMany({
        where: { tontineId: round.tontine.id },
        orderBy: { roundNumber: "asc" },
        take: 10_001,
        select: {
          roundNumber: true,
          payoutStatus: true,
          confirmedGrossAmount: true,
          expectedGrossAmount: true,
        },
      });
      let protection: ReturnType<typeof assessTontineFundProtection>;
      try {
        const reconciled = await readTontineRefundCommitments(database, committedRounds, {
          tontineId: round.tontine.id,
          collectionAccountId: collectionId,
          countryCode: round.tontine.countryCode,
          environment: round.tontine.environment,
          currencyCode: round.tontine.currencyCode,
        });
        protection = assessTontineFundProtection(
          wholeLedgerBalance(totals),
          reconciled,
          number,
          BigInt(snapshot.amounts.gross),
        );
      } catch {
        throw new ConflictException("Distribution commitments require reconciliation");
      }
      if (protection.fundingShortfall !== "0" || protection.sourceRoundStatus === "PAID")
        throw new ConflictException("Distribution cannot consume funds committed to other rounds");
      const pendingRelease = await database.tontineDecision.findFirst({
        where: {
          tontineId: round.tontine.id,
          type: "REFUND_FUND_RELEASE",
          status: "APPROVED",
          payload: { path: ["sourceRoundNumber"], equals: number },
        },
        select: { publicReference: true },
      });
      if (pendingRelease !== null)
        throw new ConflictException(
          "Approved refund consent requires settlement reconciliation before distribution",
        );
      const claim = await database.tontinePayout.updateMany({
        where: { id: payout.id, status: "APPROVED", snapshotHash: payout.snapshotHash },
        data: { status: "PROCESSING" },
      });
      if (claim.count !== 1) throw new ConflictException("Distribution was already claimed");
      const amounts = snapshot.amounts;
      const transaction = await this.ledger.postTransactionWithClient(
        database,
        {
          journalCode: "GENERAL",
          type: "TONTINE_PAYOUT",
          ...(snapshot.version === 3 ? { precisionVersion: 2 as const } : {}),
          businessReference: payout.publicReference,
          idempotencyKey: `tontine-payout:${payout.publicReference}`,
          currencyCode: round.tontine.currencyCode,
          countryCode: round.tontine.countryCode,
          environment: round.tontine.environment,
          description: `Distribution tontine ${reference}, tour ${String(number)}`,
          correlationId: payout.id,
          source: "tontine-payout",
          effectiveAt: now.toISOString(),
          entries: tontinePayoutLedgerEntries(snapshot, collectionId),
        },
        actor,
      );
      if (!isPostedLedgerResult(transaction))
        throw new ConflictException("Distribution ledger posting is unconfirmed");
      const paid = await database.tontinePayout.updateMany({
        where: { id: payout.id, status: "PROCESSING" },
        data: { status: "PAID", ledgerTransactionId: transaction.id, paidAt: now },
      });
      const roundPaid = await database.tontineRound.updateMany({
        where: { id: round.id, payoutStatus: "APPROVED" },
        data: { payoutStatus: "PAID" },
      });
      if (paid.count !== 1 || roundPaid.count !== 1)
        throw new ConflictException("Distribution confirmation changed concurrently");
      for (const recipient of amounts.allocations) {
        const member = await database.tontineMember.findFirst({
          where: { id: recipient.memberId, tontineId: round.tontine.id, status: "ACTIVE" },
          select: { receivedTurnAt: true },
        });
        if (member === null)
          throw new ConflictException("Distribution beneficiary changed concurrently");
        if (member.receivedTurnAt === null) {
          const updated = await database.tontineMember.updateMany({
            where: {
              id: recipient.memberId,
              tontineId: round.tontine.id,
              status: "ACTIVE",
              receivedTurnAt: null,
            },
            data: { receivedTurnAt: now },
          });
          if (updated.count !== 1)
            throw new ConflictException("Distribution beneficiary changed concurrently");
        }
        const receipt = {
          payoutReference: payout.publicReference,
          tontineReference: reference,
          roundNumber: number,
          grossAmount: amounts.gross,
          feeAmount: amounts.fee,
          taxAmount: amounts.tax,
          netAmount: amounts.net,
          allocationBps: recipient.allocationBps,
          amountReceived: recipient.amount,
          ...tontineAllocationReceiptProof(
            snapshot.version,
            amounts.allocations,
            recipient.memberId,
          ),
          ledgerTransactionId: transaction.id,
          paidAt: now.toISOString(),
        };
        const document = await database.financialDocument.create({
          data: {
            publicReference: `fnd_${randomUUID().replaceAll("-", "")}`,
            userId: recipient.userId,
            walletId: recipient.walletId,
            documentType: "PAYMENT_RECEIPT",
            status: "GENERATING",
            countryCode: round.tontine.countryCode,
            currencyCode: round.tontine.currencyCode,
            periodStart: now,
            periodEnd: now,
            sourceSnapshot: receipt,
            sourceSnapshotHash: payoutSnapshotHash(receipt),
          },
          select: { id: true, publicReference: true },
        });
        await database.financialDocumentAudit.create({
          data: {
            documentId: document.id,
            actorUserId: actor,
            action: "financial_document.tontine_payout_receipt.requested",
            details: {
              payoutReference: payout.publicReference,
              ledgerTransactionId: transaction.id,
            },
          },
        });
        await this.notifications.createWithClient(
          database,
          {
            recipientUserId: recipient.userId,
            type: "tontine.payout.paid",
            category: "TRANSACTION",
            priority: "HIGH",
            sensitivity: "PRIVATE",
            title: "Tour reçu",
            body: "Votre part du tour de tontine a été créditée sur votre wallet Mansa.",
            locale: "fr-FR",
            countryCode: round.tontine.countryCode,
            environment: round.tontine.environment,
            idempotencyKey: `tontine-paid-${payout.publicReference}-${recipient.userId}`,
            source: "tontine-payout",
            businessReference: payout.publicReference,
            correlationId: transaction.id,
            metadata: { receiptReference: document.publicReference },
          },
          actor,
        );
      }
      await this.audit(database, round, actor, "tontine.payout.paid", {
        payoutReference: payout.publicReference,
        snapshotHash: payout.snapshotHash,
        ledgerTransactionId: transaction.id,
      });
      return {
        publicReference: payout.publicReference,
        status: "PAID",
        paidAt: now,
        ledgerTransactionId: transaction.id,
      };
    });
  }
  async history(actor: string, reference: string) {
    const payouts = await this.prisma.tontinePayout.findMany({
      where: {
        round: {
          tontine: {
            publicReference: reference,
            members: {
              some: { userId: actor, status: { notIn: ["INVITED", "REMOVED", "REJECTED"] } },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      select: {
        publicReference: true,
        status: true,
        snapshot: true,
        snapshotHash: true,
        paidAt: true,
        ledgerTransactionId: true,
        createdAt: true,
        round: { select: { roundNumber: true } },
      },
      take: 100,
    });
    return payouts.map((item) => ({
      ...this.present(item),
      createdAt: item.createdAt,
      roundNumber: item.round.roundNumber,
    }));
  }
  async receipt(actor: string, reference: string, number: number) {
    if (!Number.isInteger(number) || number < 1)
      throw new BadRequestException("Invalid round number");
    const payout = await this.prisma.tontinePayout.findFirst({
      where: {
        status: "PAID",
        round: { roundNumber: number, tontine: { publicReference: reference } },
      },
      select: {
        publicReference: true,
        ledgerTransactionId: true,
        snapshot: true,
        paidAt: true,
        snapshotHash: true,
        ledgerTransaction: { include: { entries: true } },
        round: {
          select: {
            roundNumber: true,
            tontine: {
              select: {
                publicReference: true,
                currencyCode: true,
                countryCode: true,
                environment: true,
                creatorUserId: true,
                collectionLedgerAccountId: true,
              },
            },
          },
        },
      },
    });
    if (payout === null) throw new ConflictException("Distribution receipt is unavailable");
    const document = await this.prisma.financialDocument.findFirst({
      where: {
        userId: actor,
        documentType: "PAYMENT_RECEIPT",
        sourceSnapshot: { path: ["payoutReference"], equals: payout.publicReference },
      },
      select: {
        publicReference: true,
        status: true,
        sourceSnapshot: true,
        sourceSnapshotHash: true,
        countryCode: true,
        currencyCode: true,
      },
    });
    if (document === null) throw new ConflictException("Distribution receipt is unavailable");
    if (
      !["GENERATING", "ISSUED", "AVAILABLE"].includes(document.status) ||
      document.sourceSnapshotHash !== payoutSnapshotHash(document.sourceSnapshot) ||
      typeof document.sourceSnapshot !== "object" ||
      document.sourceSnapshot === null ||
      Array.isArray(document.sourceSnapshot) ||
      document.sourceSnapshot.ledgerTransactionId !== payout.ledgerTransactionId
    )
      throw new ConflictException("Distribution receipt is unavailable");
    try {
      const receipt = parseTontineReceipt(document.sourceSnapshot);
      const preparation = this.snapshot(payout);
      const allocation = preparation.amounts.allocations.find((item) => item.userId === actor);
      if (preparation.version === 3) {
        const group = payout.round.tontine;
        if (
          payout.ledgerTransaction === null ||
          group.collectionLedgerAccountId === null ||
          payout.paidAt === null
        )
          throw new Error("Exact receipt Ledger evidence is missing");
        assertTontinePayoutPosting(
          preparation,
          group.collectionLedgerAccountId,
          payout.ledgerTransaction,
          {
            reference: payout.publicReference,
            actor: group.creatorUserId,
            paidAt: payout.paidAt,
            countryCode: group.countryCode,
            currencyCode: group.currencyCode,
            environment: group.environment,
          },
        );
      }
      if (
        allocation === undefined ||
        receipt.payoutReference !== payout.publicReference ||
        receipt.tontineReference !== reference ||
        receipt.roundNumber !== number ||
        receipt.paidAt !== payout.paidAt?.toISOString() ||
        payout.round.roundNumber !== number ||
        payout.round.tontine.publicReference !== reference ||
        document.currencyCode !== payout.round.tontine.currencyCode ||
        document.countryCode !== payout.round.tontine.countryCode ||
        receipt.grossAmount !== preparation.amounts.gross ||
        receipt.feeAmount !== preparation.amounts.fee ||
        receipt.taxAmount !== preparation.amounts.tax ||
        receipt.netAmount !== preparation.amounts.net ||
        receipt.amountReceived !== allocation.amount ||
        receipt.allocationBps !== allocation.allocationBps ||
        payoutSnapshotHash({
          allocationPolicy: receipt.allocationPolicy ?? null,
          allocationShares: receipt.allocationShares ?? null,
          allocationIndex: receipt.allocationIndex ?? null,
          amountReceivedFractionalAtoms: receipt.amountReceivedFractionalAtoms ?? null,
        }) !==
          payoutSnapshotHash({
            allocationPolicy:
              preparation.version === 3
                ? "EXACT_FRACTIONAL_V1"
                : preparation.version === 2
                  ? "LARGEST_REMAINDER_V1"
                  : null,
            allocationShares:
              preparation.version === 2
                ? preparation.amounts.allocations.map((item) => item.allocationBps)
                : null,
            allocationIndex:
              preparation.version === 2
                ? preparation.amounts.allocations.indexOf(allocation)
                : null,
            amountReceivedFractionalAtoms:
              preparation.version === 3 ? allocation.fractionalAtoms : null,
          })
      )
        throw new Error("Receipt differs from paid allocation");
    } catch {
      throw new ConflictException("Distribution receipt is unavailable");
    }
    return document;
  }
  async disputeEvidencePdf(
    operator: string,
    reference: string,
    disputeReference: string,
    evidenceReference: string,
  ) {
    const evidence = await this.prisma.tontineDisputeEvidence.findFirst({
      where: {
        publicReference: evidenceReference,
        dispute: { publicReference: disputeReference, tontine: { publicReference: reference } },
      },
      select: {
        publicReference: true,
        submittedByUserId: true,
        dispute: { select: { tontineId: true } },
        financialDocument: {
          select: { publicReference: true, userId: true, documentType: true, sourceSnapshot: true },
        },
      },
    });
    if (evidence === null) throw new UnauthorizedException("Dispute receipt is unavailable");
    if (
      evidence.financialDocument.userId === null ||
      evidence.financialDocument.userId !== evidence.submittedByUserId ||
      evidence.financialDocument.documentType !== "PAYMENT_RECEIPT"
    )
      throw new UnauthorizedException("Dispute receipt is unavailable");
    let round: number;
    try {
      const snapshot = parseTontineReceipt(evidence.financialDocument.sourceSnapshot);
      if (snapshot.tontineReference !== reference) throw new Error("Receipt scope differs");
      round = snapshot.roundNumber;
    } catch {
      throw new ConflictException("Dispute receipt is unavailable");
    }
    const document = await this.receipt(evidence.financialDocument.userId, reference, round);
    if (
      document.publicReference !== evidence.financialDocument.publicReference ||
      document.currencyCode === null ||
      document.sourceSnapshotHash === null
    )
      throw new ConflictException("Dispute receipt is unavailable");
    const pdf = await renderTontineReceiptPdf({
      ...document,
      currencyCode: document.currencyCode,
      sourceSnapshotHash: document.sourceSnapshotHash,
    });
    await this.prisma.tontineAudit.create({
      data: {
        tontineId: evidence.dispute.tontineId,
        actorUserId: operator,
        action: "tontine.dispute.evidence_downloaded",
        details: {
          disputeReference,
          evidenceReference,
          documentReference: document.publicReference,
        },
      },
    });
    return pdf;
  }
  async receiptPdf(actor: string, reference: string, number: number) {
    const document = await this.receipt(actor, reference, number);
    if (document.currencyCode === null || document.sourceSnapshotHash === null)
      throw new ConflictException("Distribution receipt PDF is unavailable");
    try {
      return await renderTontineReceiptPdf({
        ...document,
        currencyCode: document.currencyCode,
        sourceSnapshotHash: document.sourceSnapshotHash,
      });
    } catch {
      throw new ConflictException("Distribution receipt PDF is unavailable");
    }
  }
}
