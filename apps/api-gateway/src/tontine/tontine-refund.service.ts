import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { NotificationService } from "../notification/notification.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import type { Prisma } from "../generated/prisma/client.js";
import { TontinePayoutService } from "./tontine-payout.service.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import {
  calculateAutomaticTontineRefund,
  TONTINE_REFUND_FORMULA,
} from "./tontine-refund-formula.js";

export interface RefundContext {
  countryCode: string;
  environment: string;
}
export interface PrepareRefundInput extends RefundContext {
  amount: string;
  note: string;
  idempotencyKey: string;
}
const select = {
  id: true,
  publicReference: true,
  tontineId: true,
  contributionId: true,
  status: true,
  amount: true,
  requestHash: true,
  snapshot: true,
  snapshotHash: true,
  makerUserId: true,
  beneficiaryUserId: true,
  complianceReviewerId: true,
  fraudReviewerId: true,
  contribution: { select: { publicReference: true } },
} as const;
type Instruction = Prisma.TontineRefundInstructionGetPayload<{ select: typeof select }>;

@Injectable()
export class TontineRefundService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payouts: TontinePayoutService,
    private readonly notifications: NotificationService,
  ) {}
  private transaction<T>(run: (database: Prisma.TransactionClient) => Promise<T>) {
    return withSerializationRetry(() =>
      this.prisma.$transaction(run, { isolationLevel: "Serializable" }),
    );
  }
  private async notifyConsent(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    decisionReference: string,
    recipients: string[],
    context: RefundContext,
    status: string,
  ) {
    await Promise.all(
      recipients.map((recipientUserId) =>
        this.notifications.createWithClient(
          database,
          {
            recipientUserId,
            type: "tontine.refund.consent",
            category: "INFORMATION",
            priority: "HIGH",
            sensitivity: "PRIVATE",
            title: "Consentement au remboursement",
            body:
              status === "VOTING"
                ? "Une proposition de remboursement attend votre vote. Consultez son montant et son tour d’origine."
                : status === "APPROVED"
                  ? "Le consentement collectif est enregistré. Aucun fonds n’a été libéré et aucun paiement n’a été effectué."
                  : "La proposition de remboursement n’a pas obtenu l’accord unanime. Aucun fonds n’a été libéré.",
            locale: "fr-FR",
            ...context,
            idempotencyKey: `tontine-refund-consent-${decisionReference}-${status}-${recipientUserId}`,
            source: "tontine-governance",
            businessReference: reference,
            correlationId: decisionReference,
            metadata: { decisionReference, status, fundsReleased: false },
          },
          actor,
        ),
      ),
    );
  }
  private context(input: RefundContext) {
    if (
      typeof input.countryCode !== "string" ||
      typeof input.environment !== "string" ||
      !/^[A-Z]{2}$/.test(input.countryCode) ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(input.environment)
    )
      throw new BadRequestException("Invalid refund context");
  }
  private note(value: string) {
    if (typeof value !== "string" || value.trim().length < 3 || value.length > 500)
      throw new BadRequestException("A refund decision reason is required");
    return value.trim();
  }
  private present(instruction: Instruction) {
    if (payoutSnapshotHash(instruction.snapshot) !== instruction.snapshotHash)
      throw new ConflictException("Refund instruction evidence is invalid");
    const snapshot = instruction.snapshot;
    if (
      typeof snapshot !== "object" ||
      snapshot === null ||
      Array.isArray(snapshot) ||
      snapshot.version !== 1 ||
      snapshot.amount !== instruction.amount.toString() ||
      snapshot.beneficiaryUserId !== instruction.beneficiaryUserId ||
      typeof snapshot.note !== "string"
    )
      throw new ConflictException("Refund instruction snapshot is invalid");
    const assessment = snapshot.assessment;
    if (
      typeof assessment !== "object" ||
      assessment === null ||
      Array.isArray(assessment) ||
      typeof assessment.currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(assessment.currencyCode) ||
      assessment.contributionReference !== instruction.contribution.publicReference
    )
      throw new ConflictException("Refund assessment snapshot is invalid");
    return {
      publicReference: instruction.publicReference,
      status: instruction.status,
      amount: instruction.amount.toString(),
      currencyCode: assessment.currencyCode,
      reason: snapshot.note,
      contributionReference: instruction.contribution.publicReference,
      complianceReviewed: instruction.complianceReviewerId !== null,
      fraudReviewed: instruction.fraudReviewerId !== null,
      executionAvailable: false,
      readiness: "REFUND_EXECUTION_NOT_IMPLEMENTED",
    };
  }
  private async consentEvidence(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    refundReference: string,
    input: RefundContext,
  ) {
    const instruction = await database.tontineRefundInstruction.findFirst({
      where: {
        publicReference: refundReference,
        tontine: { publicReference: reference, ...input },
      },
      select,
    });
    if (instruction === null) throw new UnauthorizedException("Refund instruction is unavailable");
    const presented = this.present(instruction);
    if (
      instruction.status !== "APPROVED" ||
      instruction.complianceReviewerId === null ||
      instruction.fraudReviewerId === null
    )
      throw new ConflictException("Refund requires both independent reviews before consent");
    const group = await database.tontine.findFirst({
      where: { id: instruction.tontineId },
      select: { governancePolicy: true },
    });
    const owner = await database.tontineContribution.findFirst({
      where: { id: instruction.contributionId, tontineId: instruction.tontineId },
      select: { member: { select: { userId: true } } },
    });
    if (group === null || owner?.member.userId !== instruction.beneficiaryUserId)
      throw new ConflictException("Refund beneficiary or policy changed");
    const assessment = await this.payouts.refundAssessmentWithClient(
      database,
      actor,
      reference,
      presented.contributionReference,
      input.countryCode,
      input.environment,
    );
    const snapshot = {
      version: 1,
      amount: presented.amount,
      note: presented.reason,
      refundPolicyHash: payoutSnapshotHash(group.governancePolicy ?? {}),
      beneficiaryUserId: instruction.beneficiaryUserId,
      assessment,
    };
    if (payoutSnapshotHash(snapshot) !== instruction.snapshotHash)
      throw new ConflictException("Refund position changed since preparation");
    return {
      instruction,
      assessment,
      payload: {
        version: 1,
        refundReference,
        countryCode: input.countryCode,
        environment: input.environment,
        snapshotHash: instruction.snapshotHash,
        contributionReference: presented.contributionReference,
        amount: presented.amount,
        currencyCode: presented.currencyCode,
        sourceRoundNumber: assessment.fundProtection.sourceRoundNumber,
        reason: presented.reason,
      },
    };
  }
  /** Internal execution preflight; not a controller endpoint. */
  verifySettlementEvidence(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    refundReference: string,
    input: RefundContext,
  ) {
    this.context(input);
    return this.consentEvidence(database, actor, reference, refundReference, input);
  }
  async proposeConsent(
    actor: string,
    reference: string,
    refundReference: string,
    input: RefundContext & { expiresAt: string },
  ) {
    this.context(input);
    const expiresAt = new Date(input.expiresAt);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date())
      throw new BadRequestException("Consent expiry must be in the future");
    const context = { countryCode: input.countryCode, environment: input.environment };
    return this.transaction(async (database) => {
      const group = await database.tontine.findFirst({
        where: {
          publicReference: reference,
          ...context,
          creatorUserId: actor,
          members: { some: { userId: actor, status: "ACTIVE" } },
        },
        select: { id: true, members: { where: { status: "ACTIVE" }, select: { userId: true } } },
      });
      if (group === null || group.members.length === 0)
        throw new UnauthorizedException("Only the active creator can propose refund consent");
      const evidence = await this.consentEvidence(
        database,
        actor,
        reference,
        refundReference,
        context,
      );
      if (!group.members.some((member) => member.userId === evidence.instruction.beneficiaryUserId))
        throw new ConflictException(
          "Refund beneficiary must be included in the active consent electorate",
        );
      const existing = await database.tontineDecision.findFirst({
        where: {
          tontineId: group.id,
          type: "REFUND_FUND_RELEASE",
          status: { in: ["VOTING", "APPROVED"] },
          payload: { path: ["refundReference"], equals: refundReference },
        },
        select: { publicReference: true },
      });
      if (existing !== null) throw new ConflictException("Refund consent already exists");
      const decision = await database.tontineDecision.create({
        data: {
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          tontineId: group.id,
          type: "REFUND_FUND_RELEASE",
          status: "VOTING",
          proposedByUserId: actor,
          payload: evidence.payload,
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: group.members.map((member) => member.userId),
            requiredApprovals: group.members.length,
          },
          expiresAt,
        },
        select: { publicReference: true, status: true, payload: true, expiresAt: true },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.refund.consent_proposed",
          details: { decisionReference: decision.publicReference, ...evidence.payload },
        },
      });
      await this.notifyConsent(
        database,
        actor,
        reference,
        decision.publicReference,
        group.members.map((member) => member.userId),
        context,
        "VOTING",
      );
      return { ...decision, executionAvailable: false, fundsReleased: false };
    });
  }
  async previewConsent(actor: string, reference: string, refundReference: string) {
    return this.transaction(async (database) => {
      const group = await database.tontine.findFirst({
        where: {
          publicReference: reference,
          creatorUserId: actor,
          members: { some: { userId: actor, status: "ACTIVE" } },
        },
        select: {
          id: true,
          countryCode: true,
          environment: true,
          members: { where: { status: "ACTIVE" }, select: { userId: true } },
        },
      });
      if (group === null)
        throw new UnauthorizedException("Only the active creator can preview refund consent");
      const context = { countryCode: group.countryCode, environment: group.environment };
      const evidence = await this.consentEvidence(
        database,
        actor,
        reference,
        refundReference,
        context,
      );
      if (!group.members.some((member) => member.userId === evidence.instruction.beneficiaryUserId))
        throw new ConflictException(
          "Refund beneficiary must be included in the active consent electorate",
        );
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.refund.consent_previewed",
          details: { refundReference, snapshotHash: evidence.payload.snapshotHash },
        },
      });
      return { payload: evidence.payload, executionAvailable: false, fundsReleased: false };
    });
  }
  async automaticQuote(
    actor: string,
    reference: string,
    contributionReference: string,
    input: RefundContext,
  ) {
    this.context(input);
    return this.transaction(async (database) => {
      const group = await database.tontine.findFirst({
        where: { publicReference: reference, ...input },
        select: { id: true, governancePolicy: true },
      });
      const policy = group?.governancePolicy;
      const operations =
        policy !== null && typeof policy === "object" && !Array.isArray(policy)
          ? policy.refundOperations
          : null;
      if (
        operations === null ||
        typeof operations !== "object" ||
        Array.isArray(operations) ||
        operations.version !== 1 ||
        operations.mode !== "AUTOMATIC" ||
        typeof operations.automaticExecutionEnabled !== "boolean" ||
        operations.formula === undefined ||
        payoutSnapshotHash(operations.formula) !== payoutSnapshotHash(TONTINE_REFUND_FORMULA)
      )
        throw new ConflictException("Approved automatic refund formula is unavailable");
      if (group === null) throw new UnauthorizedException("Refund quote is unavailable");
      const assessment = await this.payouts.refundAssessmentWithClient(
        database,
        actor,
        reference,
        contributionReference,
        input.countryCode,
        input.environment,
      );
      const contribution = await database.tontineContribution.findFirst({
        where: { tontineId: group.id, publicReference: contributionReference },
        select: { id: true },
      });
      if (contribution === null)
        throw new UnauthorizedException("Refund contribution is unavailable");
      const pending = await database.tontineRefundInstruction.aggregate({
        where: { contributionId: contribution.id, status: { not: "REJECTED" } },
        _sum: { amount: true },
      });
      const quote = calculateAutomaticTontineRefund({
        principal: BigInt(assessment.amounts.principal),
        paidPrincipal: 0n,
        pendingPrincipal: pending._sum.amount ?? 0n,
        originalPaymentVerified: assessment.originalPaymentVerified,
        hasReceivedTurn: assessment.hasReceivedTurn,
        unresolvedDisputes: assessment.checks.unresolvedDisputes,
        successionOrIncident: assessment.checks.memberIncidents > 0,
      });
      const blockers = assessment.blockers.filter(
        (blocker) =>
          !["REFUND_EXECUTION_NOT_IMPLEMENTED", "FUND_RELEASE_AUTHORIZATION_REQUIRED"].includes(
            blocker,
          ),
      );
      // No repayment amount is inferred from a transaction count: unmatched history remains manual.
      if (assessment.checks.priorRefundTransactions > 0)
        blockers.push("REFUND_HISTORY_REQUIRES_RECONCILIATION");
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.refund.automatic_quote",
          details: {
            contributionReference,
            formula: TONTINE_REFUND_FORMULA,
            pendingPrincipal: (pending._sum.amount ?? 0n).toString(),
            blockers,
          },
        },
      });
      return {
        ...quote,
        eligible: quote.eligible && blockers.length === 0,
        amount: blockers.length === 0 ? quote.amount : null,
        manualReasons: [...quote.manualReasons, ...blockers],
        contributionReference,
        currencyCode: assessment.currencyCode,
        ...input,
      };
    });
  }
  async voteConsent(
    actor: string,
    reference: string,
    decisionReference: string,
    input: RefundContext & { choice: "APPROVE" | "REJECT" | "ABSTAIN" },
  ) {
    this.context(input);
    if (!["APPROVE", "REJECT", "ABSTAIN"].includes(input.choice))
      throw new BadRequestException("Invalid consent vote");
    const context = { countryCode: input.countryCode, environment: input.environment };
    return this.transaction(async (database) => {
      const decision = await database.tontineDecision.findFirst({
        where: {
          publicReference: decisionReference,
          type: "REFUND_FUND_RELEASE",
          tontine: {
            publicReference: reference,
            ...context,
            members: { some: { userId: actor, status: "ACTIVE" } },
          },
        },
        select: {
          id: true,
          tontineId: true,
          status: true,
          expiresAt: true,
          payload: true,
          quorumRule: true,
          tontine: {
            select: { members: { where: { status: "ACTIVE" }, select: { userId: true } } },
          },
        },
      });
      if (decision === null) throw new UnauthorizedException("Refund consent is unavailable");
      if (decision.status !== "VOTING")
        throw new ConflictException("Refund consent is no longer open");
      if (decision.expiresAt <= new Date()) {
        const expired = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING" },
          data: { status: "EXPIRED" },
        });
        if (expired.count !== 1)
          throw new ConflictException("Refund consent finalized concurrently");
        await database.tontineAudit.create({
          data: {
            tontineId: decision.tontineId,
            actorUserId: actor,
            action: "tontine.refund.consent_expired",
            details: { decisionReference, fundsReleased: false },
          },
        });
        return {
          publicReference: decisionReference,
          status: "EXPIRED",
          executionAvailable: false,
          fundsReleased: false,
        };
      }
      const quorum = decision.quorumRule;
      if (
        quorum === null ||
        typeof quorum !== "object" ||
        Array.isArray(quorum) ||
        quorum.mode !== "UNANIMOUS_ACTIVE_MEMBERS" ||
        !Array.isArray(quorum.eligibleVoterUserIds)
      )
        throw new ConflictException("Invalid consent electorate");
      const voters = quorum.eligibleVoterUserIds;
      if (
        voters.length === 0 ||
        voters.some((value) => typeof value !== "string") ||
        new Set(voters).size !== voters.length ||
        quorum.requiredApprovals !== voters.length ||
        voters.length !== decision.tontine.members.length ||
        !decision.tontine.members.every((member) => voters.includes(member.userId)) ||
        !voters.includes(actor)
      )
        throw new ConflictException("Consent electorate changed");
      await database.tontineDecisionVote.upsert({
        where: { decisionId_voterUserId: { decisionId: decision.id, voterUserId: actor } },
        create: { decisionId: decision.id, voterUserId: actor, choice: input.choice },
        update: { choice: input.choice },
      });
      const votes = await database.tontineDecisionVote.findMany({
        where: { decisionId: decision.id },
        select: { voterUserId: true, choice: true },
      });
      const complete = voters.every((voter) => votes.some((vote) => vote.voterUserId === voter));
      const approved =
        complete &&
        voters.every((voter) =>
          votes.some((vote) => vote.voterUserId === voter && vote.choice === "APPROVE"),
        );
      if (approved) {
        const payload = decision.payload;
        if (
          payload === null ||
          typeof payload !== "object" ||
          Array.isArray(payload) ||
          typeof payload.refundReference !== "string"
        )
          throw new ConflictException("Invalid refund consent evidence");
        const fresh = await this.consentEvidence(
          database,
          actor,
          reference,
          payload.refundReference,
          context,
        );
        if (!voters.includes(fresh.instruction.beneficiaryUserId))
          throw new ConflictException("Refund beneficiary is absent from the consent electorate");
        if (payoutSnapshotHash(fresh.payload) !== payoutSnapshotHash(payload))
          throw new ConflictException("Refund consent evidence changed");
      }
      const status = !complete ? "VOTING" : approved ? "APPROVED" : "REJECTED";
      if (complete) {
        const claimed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status, ...(approved ? { approvedAt: new Date() } : {}) },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Refund consent finalized concurrently");
        await this.notifyConsent(
          database,
          actor,
          reference,
          decisionReference,
          decision.tontine.members.map((member) => member.userId),
          context,
          status,
        );
      }
      await database.tontineAudit.create({
        data: {
          tontineId: decision.tontineId,
          actorUserId: actor,
          action: "tontine.refund.consent_vote",
          details: { decisionReference, choice: input.choice, status, fundsReleased: false },
        },
      });
      return {
        publicReference: decisionReference,
        status,
        votesReceived: votes.length,
        votesRequired: voters.length,
        executionAvailable: false,
        fundsReleased: false,
      };
    });
  }
  async read(actor: string, reference: string, refundReference: string, input: RefundContext) {
    this.context(input);
    return this.transaction(async (database) => {
      const instruction = await database.tontineRefundInstruction.findFirst({
        where: {
          publicReference: refundReference,
          tontine: {
            publicReference: reference,
            countryCode: input.countryCode,
            environment: input.environment,
          },
        },
        select,
      });
      if (instruction === null)
        throw new UnauthorizedException("Refund instruction is unavailable");
      const result = this.present(instruction);
      const decision = await database.tontineDecision.findFirst({
        where: {
          tontineId: instruction.tontineId,
          type: "REFUND_FUND_RELEASE",
          payload: { path: ["refundReference"], equals: refundReference },
        },
        orderBy: [{ createdAt: "desc" }, { publicReference: "desc" }],
        select: {
          publicReference: true,
          status: true,
          payload: true,
          quorumRule: true,
          expiresAt: true,
          votes: { select: { voterUserId: true, choice: true } },
        },
      });
      let collectiveConsent = null;
      if (decision !== null) {
        const payload = decision.payload;
        const snapshot = instruction.snapshot;
        const assessment =
          snapshot !== null && typeof snapshot === "object" && !Array.isArray(snapshot)
            ? snapshot.assessment
            : null;
        const protection =
          assessment !== null && typeof assessment === "object" && !Array.isArray(assessment)
            ? assessment.fundProtection
            : null;
        const sourceRound =
          protection !== null && typeof protection === "object" && !Array.isArray(protection)
            ? protection.sourceRoundNumber
            : null;
        const quorum = decision.quorumRule;
        if (
          instruction.status !== "APPROVED" ||
          payload === null ||
          typeof payload !== "object" ||
          Array.isArray(payload) ||
          payload.version !== 1 ||
          payload.refundReference !== refundReference ||
          payload.snapshotHash !== instruction.snapshotHash ||
          payload.amount !== result.amount ||
          payload.currencyCode !== result.currencyCode ||
          payload.contributionReference !== result.contributionReference ||
          payload.countryCode !== input.countryCode ||
          payload.environment !== input.environment ||
          typeof payload.sourceRoundNumber !== "number" ||
          !Number.isSafeInteger(payload.sourceRoundNumber) ||
          payload.sourceRoundNumber < 1 ||
          payload.sourceRoundNumber !== sourceRound ||
          quorum === null ||
          typeof quorum !== "object" ||
          Array.isArray(quorum) ||
          quorum.mode !== "UNANIMOUS_ACTIVE_MEMBERS" ||
          !Array.isArray(quorum.eligibleVoterUserIds)
        )
          throw new ConflictException("Refund consent evidence is inconsistent");
        const voters = quorum.eligibleVoterUserIds;
        if (
          voters.length === 0 ||
          voters.some((value) => typeof value !== "string") ||
          new Set(voters).size !== voters.length ||
          quorum.requiredApprovals !== voters.length ||
          new Set(decision.votes.map((vote) => vote.voterUserId)).size !== decision.votes.length ||
          decision.votes.some((vote) => !voters.includes(vote.voterUserId))
        )
          throw new ConflictException("Refund consent electorate is inconsistent");
        const approvals = decision.votes.filter((vote) => vote.choice === "APPROVE").length;
        if (
          !["VOTING", "APPROVED", "REJECTED", "EXPIRED"].includes(decision.status) ||
          (decision.status === "APPROVED" && approvals !== voters.length) ||
          (decision.status === "REJECTED" &&
            (decision.votes.length !== voters.length || approvals === voters.length))
        )
          throw new ConflictException("Refund consent result is inconsistent");
        collectiveConsent = {
          publicReference: decision.publicReference,
          status: decision.status,
          sourceRoundNumber: payload.sourceRoundNumber,
          approvals,
          votesReceived: decision.votes.length,
          votesRequired: voters.length,
          expiresAt: decision.expiresAt.toISOString(),
          expired:
            decision.status === "EXPIRED" ||
            (decision.status === "VOTING" && decision.expiresAt <= new Date()),
          fundsReleased: false as const,
          executionAvailable: false as const,
        };
      }
      await database.tontineAudit.create({
        data: {
          tontineId: instruction.tontineId,
          actorUserId: actor,
          action: "tontine.refund.viewed",
          details: { refundReference },
        },
      });
      const reviewNotice = await database.tontineAudit.findFirst({
        where: {
          tontineId: instruction.tontineId,
          action: "tontine.refund.automatic_review_required",
          details: { path: ["refundReference"], equals: refundReference },
        },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      return {
        ...result,
        collectiveConsent,
        automaticReviewNotice:
          reviewNotice === null
            ? null
            : {
                recordedAt: reviewNotice.createdAt.toISOString(),
                paymentStatus: "NOT_INFERRED" as const,
              },
      };
    });
  }
  async prepare(
    actor: string,
    reference: string,
    contributionReference: string,
    input: PrepareRefundInput,
  ) {
    return this.prepareForMode(actor, reference, contributionReference, input, "MANUAL");
  }
  async prepareAutomatic(
    actor: string,
    reference: string,
    contributionReference: string,
    input: Omit<PrepareRefundInput, "amount">,
  ) {
    return this.prepareForMode(actor, reference, contributionReference, input, "AUTOMATIC");
  }
  private async prepareForMode(
    actor: string,
    reference: string,
    contributionReference: string,
    input: RefundContext & { amount?: string; note: string; idempotencyKey: string },
    mode: "MANUAL" | "AUTOMATIC",
  ) {
    this.context(input);
    const note = this.note(input.note);
    if (
      (mode === "MANUAL" &&
        (typeof input.amount !== "string" || !/^[1-9]\d{0,18}$/.test(input.amount))) ||
      (mode === "AUTOMATIC" && input.amount !== undefined) ||
      typeof input.idempotencyKey !== "string" ||
      !/^[A-Za-z0-9_.-]{8,150}$/.test(input.idempotencyKey)
    )
      throw new BadRequestException("Invalid refund amount or idempotency key");
    const requestHash = payoutSnapshotHash({
      actor,
      reference,
      contributionReference,
      ...(mode === "MANUAL" ? { amount: input.amount } : { mode, formula: TONTINE_REFUND_FORMULA }),
      note,
      countryCode: input.countryCode,
      environment: input.environment,
    });
    return this.transaction(async (database) => {
      const group = await database.tontine.findFirst({
        where: {
          publicReference: reference,
          countryCode: input.countryCode,
          environment: input.environment,
        },
        select: { id: true, governancePolicy: true },
      });
      if (group === null) throw new UnauthorizedException("Refund preparation is unavailable");
      const existing = await database.tontineRefundInstruction.findFirst({
        where: { tontineId: group.id, idempotencyKey: input.idempotencyKey },
        select,
      });
      if (existing !== null) {
        if (existing.makerUserId !== actor || existing.requestHash !== requestHash)
          throw new ConflictException(
            "Refund idempotency key was already used for another request",
          );
        return this.present(existing);
      }
      const policy = group.governancePolicy;
      if (policy !== null && (typeof policy !== "object" || Array.isArray(policy)))
        throw new ConflictException("Refund policy is invalid");
      const operations = policy?.refundOperations;
      if (
        operations !== undefined &&
        (typeof operations !== "object" ||
          operations === null ||
          Array.isArray(operations) ||
          operations.mode !== mode ||
          operations.version !== 1 ||
          (mode === "MANUAL"
            ? operations.automaticExecutionEnabled !== false
            : operations.automaticExecutionEnabled !== true ||
              operations.formula === undefined ||
              payoutSnapshotHash(operations.formula) !==
                payoutSnapshotHash(TONTINE_REFUND_FORMULA)))
      )
        throw new ConflictException("Manual refunds are not selected for this tontine");
      if (mode === "AUTOMATIC" && operations === undefined)
        throw new ConflictException("Automatic refund formula is unavailable");
      const contribution = await database.tontineContribution.findFirst({
        where: { publicReference: contributionReference, tontineId: group.id },
        select: { id: true, member: { select: { userId: true } } },
      });
      if (contribution === null)
        throw new UnauthorizedException("Refund contribution is unavailable");
      if (
        (await database.user.findFirst({
          where: { id: actor, status: "ACTIVE" },
          select: { id: true },
        })) === null
      )
        throw new UnauthorizedException("Refund maker account is unavailable");
      const assessment = await this.payouts.refundAssessmentWithClient(
        database,
        actor,
        reference,
        contributionReference,
        input.countryCode,
        input.environment,
      );
      if (
        assessment.blockers.some(
          (blocker) =>
            !["REFUND_EXECUTION_NOT_IMPLEMENTED", "FUND_RELEASE_AUTHORIZATION_REQUIRED"].includes(
              blocker,
            ),
        )
      )
        throw new ConflictException("Refund requires a separate financial or succession review");
      const reserved = await database.tontineRefundInstruction.aggregate({
        where: { contributionId: contribution.id, status: { not: "REJECTED" } },
        _sum: { amount: true },
      });
      let amount = input.amount;
      if (mode === "AUTOMATIC") {
        const quote = calculateAutomaticTontineRefund({
          principal: BigInt(assessment.amounts.principal),
          paidPrincipal: 0n,
          pendingPrincipal: reserved._sum.amount ?? 0n,
          originalPaymentVerified: assessment.originalPaymentVerified,
          hasReceivedTurn: assessment.hasReceivedTurn,
          unresolvedDisputes: assessment.checks.unresolvedDisputes,
          successionOrIncident: assessment.checks.memberIncidents > 0,
        });
        if (
          !quote.eligible ||
          quote.amount === null ||
          assessment.checks.priorRefundTransactions !== 0
        )
          throw new ConflictException("Automatic refund requires manual reconciliation");
        amount = quote.amount;
      }
      if (amount === undefined) throw new BadRequestException("Refund amount is required");
      if (BigInt(amount) + (reserved._sum.amount ?? 0n) > BigInt(assessment.amounts.principal))
        throw new ConflictException("Refund instructions exceed the verified principal");
      const snapshot = {
        version: 1,
        amount,
        note,
        refundPolicyHash: payoutSnapshotHash(policy ?? {}),
        beneficiaryUserId: contribution.member.userId,
        assessment,
      };
      const instruction = await database.tontineRefundInstruction.create({
        data: {
          publicReference: `tnrf_${randomUUID().replaceAll("-", "")}`,
          tontineId: group.id,
          contributionId: contribution.id,
          idempotencyKey: input.idempotencyKey,
          requestHash,
          amount: BigInt(amount),
          snapshot,
          snapshotHash: payoutSnapshotHash(snapshot),
          makerUserId: actor,
          beneficiaryUserId: contribution.member.userId,
        },
        select,
      });
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.refund.prepared",
          details: {
            refundReference: instruction.publicReference,
            note,
            snapshotHash: instruction.snapshotHash,
            contributionReference,
            mode,
          },
        },
      });
      return this.present(instruction);
    });
  }
  async review(
    actor: string,
    reference: string,
    refundReference: string,
    input: RefundContext,
    phase: "COMPLIANCE" | "FRAUD",
    approve: boolean,
    reason: string,
  ) {
    this.context(input);
    const note = this.note(reason);
    if (!["COMPLIANCE", "FRAUD"].includes(phase) || typeof approve !== "boolean")
      throw new BadRequestException("Invalid refund decision");
    return this.transaction(async (database) => {
      const instruction = await database.tontineRefundInstruction.findFirst({
        where: {
          publicReference: refundReference,
          tontine: {
            publicReference: reference,
            countryCode: input.countryCode,
            environment: input.environment,
          },
        },
        select,
      });
      if (instruction === null)
        throw new UnauthorizedException("Refund instruction is unavailable");
      this.present(instruction);
      if (
        [
          instruction.makerUserId,
          instruction.beneficiaryUserId,
          phase === "COMPLIANCE" ? instruction.fraudReviewerId : instruction.complianceReviewerId,
        ].includes(actor)
      )
        throw new UnauthorizedException("Refund requires independent reviewers");
      if (
        (await database.user.findFirst({
          where: { id: actor, status: "ACTIVE" },
          select: { id: true },
        })) === null
      )
        throw new UnauthorizedException("Refund reviewer is unavailable");
      const own =
        phase === "COMPLIANCE" ? instruction.complianceReviewerId : instruction.fraudReviewerId;
      if (own === actor && approve && ["PENDING_REVIEW", "APPROVED"].includes(instruction.status))
        return this.present(instruction);
      if (
        instruction.status !== "PENDING_REVIEW" ||
        own !== null ||
        (phase === "FRAUD" && instruction.complianceReviewerId === null)
      )
        throw new ConflictException("Refund review is no longer available");
      if (approve) {
        const group = await database.tontine.findFirst({
          where: { id: instruction.tontineId },
          select: { governancePolicy: true },
        });
        if (group === null) throw new ConflictException("Refund policy is unavailable");
        const owner = await database.tontineContribution.findFirst({
          where: { id: instruction.contributionId, tontineId: instruction.tontineId },
          select: { member: { select: { userId: true } } },
        });
        if (owner?.member.userId !== instruction.beneficiaryUserId)
          throw new ConflictException("Refund beneficiary changed since preparation");
        const assessment = await this.payouts.refundAssessmentWithClient(
          database,
          actor,
          reference,
          instruction.contribution.publicReference,
          input.countryCode,
          input.environment,
        );
        const snapshot = {
          version: 1,
          amount: instruction.amount.toString(),
          note: this.present(instruction).reason,
          refundPolicyHash: payoutSnapshotHash(group.governancePolicy ?? {}),
          beneficiaryUserId: instruction.beneficiaryUserId,
          assessment,
        };
        if (payoutSnapshotHash(snapshot) !== instruction.snapshotHash)
          throw new ConflictException("Refund position changed since preparation");
      }
      const status = !approve ? "REJECTED" : phase === "FRAUD" ? "APPROVED" : "PENDING_REVIEW";
      const changed = await database.tontineRefundInstruction.updateMany({
        where: {
          id: instruction.id,
          status: "PENDING_REVIEW",
          snapshotHash: instruction.snapshotHash,
          complianceReviewerId: instruction.complianceReviewerId,
          fraudReviewerId: instruction.fraudReviewerId,
        },
        data: {
          status,
          ...(phase === "COMPLIANCE"
            ? { complianceReviewerId: actor }
            : { fraudReviewerId: actor }),
        },
      });
      if (changed.count !== 1) throw new ConflictException("Refund review changed concurrently");
      await database.tontineAudit.create({
        data: {
          tontineId: instruction.tontineId,
          actorUserId: actor,
          action: "tontine.refund.reviewed",
          details: {
            refundReference,
            phase,
            approve,
            note,
            snapshotHash: instruction.snapshotHash,
          },
        },
      });
      return this.present({
        ...instruction,
        status,
        ...(phase === "COMPLIANCE" ? { complianceReviewerId: actor } : { fraudReviewerId: actor }),
      });
    });
  }
}
