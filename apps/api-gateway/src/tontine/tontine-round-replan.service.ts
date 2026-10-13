import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import type { Prisma } from "../generated/prisma/client.js";
import { NotificationService } from "../notification/notification.service.js";
import { TontineRefundSettlementService } from "./tontine-refund-settlement.service.js";
import { readTontineRefundCommitments } from "./tontine-refund-commitment-reader.js";
import { assessTontineFundProtection } from "./tontine-fund-protection.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { beneficiaryRoundSelect, contributionEvidenceSelect } from "./tontine.service.js";
import { assessReplacementContributions } from "./tontine-replacement-assessment.js";
import { assessTontineBeneficiaries } from "./tontine-beneficiary-policy.js";
import {
  assertRoundReplanElectorate,
  buildRoundReplan,
  parseRoundReplan,
  ROUND_REPLAN_TYPE,
} from "./tontine-round-replan-policy.js";
import type { RefundContext } from "./tontine-refund.service.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";

@Injectable()
export class TontineRoundReplanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settlements: TontineRefundSettlementService,
    private readonly notifications: NotificationService,
  ) {}
  private transaction<T>(run: (database: Prisma.TransactionClient) => Promise<T>) {
    return withSerializationRetry(() =>
      this.prisma.$transaction(run, { isolationLevel: "Serializable" }),
    );
  }
  private async group(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    context: RefundContext,
    operator: boolean,
    permissionCode: string = TONTINE_PERMISSIONS.complianceReview,
  ) {
    if (
      !actor ||
      typeof context.environment !== "string" ||
      typeof context.countryCode !== "string" ||
      !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(reference) ||
      !/^[A-Z]{2}$/.test(context.countryCode) ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment)
    )
      throw new BadRequestException("Invalid reconciliation context");
    const schema = await database.$queryRaw<
      { available: boolean }[]
    >`SELECT to_regprocedure('public.protect_tontine_round_replan()') IS NOT NULL AS available`;
    if (schema.length !== 1 || schema[0]?.available !== true)
      throw new ConflictException("Round replan migration is required");
    const now = new Date();
    if (
      operator &&
      (await database.roleAssignment.findFirst({
        where: {
          userId: actor,
          scopeType: "GLOBAL",
          revokedAt: null,
          validFrom: { lte: now },
          AND: [
            { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
            { OR: [{ countryCode: null }, { countryCode: context.countryCode }] },
            { OR: [{ environment: null }, { environment: context.environment }] },
          ],
          role: {
            status: "ACTIVE",
            permissions: { some: { permission: { code: permissionCode } } },
          },
        },
        select: { id: true },
      })) === null
    )
      throw new UnauthorizedException("Reconciliation permission unavailable");
    if (
      (await database.user.findFirst({
        where: { id: actor, status: "ACTIVE" },
        select: { id: true },
      })) === null
    )
      throw new UnauthorizedException("Reconciliation actor unavailable");
    const group = await database.tontine.findFirst({
      where: {
        publicReference: reference,
        countryCode: context.countryCode,
        environment: context.environment,
        ...(operator ? {} : { members: { some: { userId: actor, status: "ACTIVE" } } }),
      },
      select: {
        id: true,
        status: true,
        countryCode: true,
        environment: true,
        currencyCode: true,
        collectionLedgerAccountId: true,
        termsVersion: true,
        governancePolicy: true,
        members: {
          where: { status: "ACTIVE" },
          orderBy: { userId: "asc" },
          take: 10_001,
          select: { userId: true },
        },
        ruleVersions: {
          orderBy: { version: "desc" },
          take: 1,
          select: { id: true, version: true, termsHash: true, payoutPolicyRef: true },
        },
      },
    });
    if (
      group === null ||
      !["ACTIVE", "PAUSED"].includes(group.status) ||
      group.members.length === 0 ||
      group.members.length > 10_000 ||
      group.ruleVersions.length !== 1
    )
      throw new UnauthorizedException("Reconciliation group unavailable");
    return group;
  }
  private async evidence(
    database: Prisma.TransactionClient,
    group: Awaited<ReturnType<TontineRoundReplanService["group"]>>,
    number: number,
  ) {
    if (!Number.isSafeInteger(number) || number < 1)
      throw new BadRequestException("Invalid reconciliation round");
    const source = await database.tontineRound.findFirst({
      where: { tontineId: group.id, roundNumber: number },
      select: {
        id: true,
        roundNumber: true,
        dueAt: true,
        graceEndsAt: true,
        expectedGrossAmount: true,
        confirmedGrossAmount: true,
        payoutStatus: true,
        ...beneficiaryRoundSelect,
        contributions: {
          orderBy: { publicReference: "asc" },
          take: 10_001,
          select: contributionEvidenceSelect,
        },
      },
    });
    if (
      source === null ||
      ["PAID", "PROCESSING", "PARTIALLY_PAID", "REVERSED", "CANCELLED"].includes(
        source.payoutStatus,
      ) ||
      source.confirmedGrossAmount !== source.expectedGrossAmount ||
      source.contributions.length > 10_000 ||
      group.collectionLedgerAccountId === null
    )
      throw new ConflictException("Round requires a separate financial resolution");
    const beneficiaries = assessTontineBeneficiaries(source, new Date());
    if (!beneficiaries.allocationValid || !beneficiaries.kycEligible)
      throw new ConflictException("Round beneficiaries require resolution");
    const recipients =
      source.beneficiaryParticipationShare?.holders.map((item) => item.member.userId) ??
      (source.beneficiaryMember === null ? [] : [source.beneficiaryMember.userId]);
    if (
      recipients.length === 0 ||
      !recipients.every((id) => group.members.some((member) => member.userId === id))
    )
      throw new ConflictException("Round beneficiaries must participate in consent");
    const postings = await database.ledgerTransaction.findMany({
      where: {
        id: {
          in: source.contributions.flatMap((item) =>
            item.ledgerTransactionId === null ? [] : [item.ledgerTransactionId],
          ),
        },
      },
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
    const collected = assessReplacementContributions(
      source.contributions,
      postings,
      group,
      new Date(),
    );
    if (
      !collected.allContributionsConfirmed ||
      !collected.contributionsLedgerVerified ||
      source.contributions.reduce((sum, item) => sum + item.amountBase, 0n) !==
        source.confirmedGrossAmount
    )
      throw new ConflictException("Original round collection evidence is invalid");
    if (
      (await database.tontineDispute.count({
        where: { tontineId: group.id, status: { not: "RESOLVED" } },
      })) > 0 ||
      (await database.tontineMemberIncident.count({
        where: { tontineId: group.id, status: { not: "REJECTED" } },
      })) > 0
    )
      throw new ConflictException("Dispute or incident resolution required");
    const context = { countryCode: group.countryCode, environment: group.environment };
    const paid = await this.settlements.verifiedRoundRefundsWithClient(
      database,
      group.id,
      number,
      context,
    );
    const rounds = await database.tontineRound.findMany({
      where: { tontineId: group.id },
      orderBy: { roundNumber: "asc" },
      take: 10_001,
      select: {
        roundNumber: true,
        payoutStatus: true,
        confirmedGrossAmount: true,
        expectedGrossAmount: true,
      },
    });
    const projected = await readTontineRefundCommitments(database, rounds, {
      ...context,
      tontineId: group.id,
      currencyCode: group.currencyCode,
      collectionAccountId: group.collectionLedgerAccountId,
    });
    const remaining = projected.find((item) => item.roundNumber === number)?.confirmedGrossAmount;
    const refunded = paid.reduce((sum, item) => sum + BigInt(item.amount), 0n);
    if (
      remaining === undefined ||
      remaining <= 0n ||
      source.confirmedGrossAmount - remaining !== refunded
    )
      throw new ConflictException("Refunds and round commitments do not reconcile");
    if (
      (await database.ledgerAccount.findFirst({
        where: {
          id: group.collectionLedgerAccountId,
          ownerType: "TECHNICAL",
          ownerId: group.id,
          subtype: "TONTINE_COLLECTION",
          status: "ACTIVE",
          normalBalance: "CREDIT",
          ...context,
          currencyCode: group.currencyCode,
        },
        select: { id: true },
      })) === null
    )
      throw new ConflictException("Collection account unavailable");
    const entries = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: group.collectionLedgerAccountId, status: "POSTED" },
      _sum: { amount: true },
    });
    const amount = (direction: string) =>
      entries.find((item) => item.direction === direction)?._sum.amount ?? 0n;
    const protection = assessTontineFundProtection(
      amount("CREDIT") - amount("DEBIT"),
      projected,
      number,
      remaining,
    );
    if (protection.fundingShortfall !== "0")
      throw new ConflictException("Other round commitments must remain fully funded");
    const payout = await database.tontinePayout.findUnique({
      where: { roundId: source.id },
      select: { publicReference: true, status: true, snapshotHash: true },
    });
    if (
      payout !== null &&
      ["PAID", "PROCESSING", "PARTIALLY_PAID", "REVERSED"].includes(payout.status)
    )
      throw new ConflictException("Existing distribution requires a separate financial resolution");
    const evidenceHash = payoutSnapshotHash({
      groupId: group.id,
      terms: group.termsVersion,
      rules: group.ruleVersions,
      policy: group.governancePolicy,
      voters: group.members.map((item) => item.userId),
      roundId: source.id,
      dueAt: source.dueAt.toISOString(),
      graceEndsAt: source.graceEndsAt?.toISOString() ?? null,
      beneficiary: source.beneficiaryMember,
      share: source.beneficiaryParticipationShare,
      allocation: source.beneficiaryAllocationSnapshot,
      payout,
      refunds: paid,
      protection,
    });
    return {
      version: 1 as const,
      roundNumber: number,
      ...context,
      currencyCode: group.currencyCode,
      originalGross: source.expectedGrossAmount.toString(),
      remainingGross: remaining.toString(),
      refundedPrincipal: refunded.toString(),
      previousDueAt: source.dueAt.toISOString(),
      evidenceHash,
    };
  }
  async preview(actor: string, reference: string, number: number, context: RefundContext) {
    return this.transaction(async (database) => {
      const group = await this.group(database, actor, reference, context, true);
      const evidence = await this.evidence(database, group, number);
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.round_replan.previewed",
          details: { ...evidence },
        },
      });
      return { ...evidence, executionAvailable: false, requiresNewPayoutReviews: true };
    });
  }
  private async dateOrder(
    database: Prisma.TransactionClient,
    tontineId: string,
    payload: ReturnType<typeof parseRoundReplan>,
  ) {
    if (payload.mode !== "DEFER") return;
    const adjacent = await database.tontineRound.findMany({
      where: { tontineId, roundNumber: { in: [payload.roundNumber - 1, payload.roundNumber + 1] } },
      select: { roundNumber: true, dueAt: true },
    });
    const previous =
      adjacent.find((round) => round.roundNumber === payload.roundNumber - 1)?.dueAt ?? null;
    const next =
      adjacent.find((round) => round.roundNumber === payload.roundNumber + 1)?.dueAt ?? null;
    const target = new Date(payload.newDueAt ?? "");
    if ((previous !== null && target <= previous) || (next !== null && target >= next))
      throw new ConflictException("Deferred date must preserve round chronology");
  }
  /** Internal preflight in the same serializable transaction as review/application. */
  async approvedPlanWithClient(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    decisionReference: string,
    context: RefundContext,
    permissionCode: string,
  ) {
    if (
      !new Set<string>([
        TONTINE_PERMISSIONS.complianceReview,
        TONTINE_PERMISSIONS.fraudReview,
        TONTINE_PERMISSIONS.deferredRoundApply,
        TONTINE_PERMISSIONS.reducedPayoutExecute,
      ]).has(permissionCode) ||
      !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(decisionReference)
    )
      throw new BadRequestException("Invalid plan execution context");
    const group = await this.group(database, actor, reference, context, true, permissionCode);
    const decision = await database.tontineDecision.findFirst({
      where: {
        tontineId: group.id,
        publicReference: decisionReference,
        type: ROUND_REPLAN_TYPE,
        status: "APPROVED",
      },
      include: { votes: { select: { voterUserId: true, choice: true } } },
    });
    if (decision === null) throw new ConflictException("Approved round plan is unavailable");
    const payload = parseRoundReplan(decision.payload);
    await this.dateOrder(database, group.id, payload);
    const voters = assertRoundReplanElectorate(
      decision.quorumRule,
      group.members.map((member) => member.userId),
    );
    if (
      payload.countryCode !== group.countryCode ||
      payload.environment !== group.environment ||
      payload.currencyCode !== group.currencyCode ||
      decision.votes.length !== voters.length ||
      new Set(decision.votes.map((vote) => vote.voterUserId)).size !== voters.length ||
      !voters.every((voter) =>
        decision.votes.some((vote) => vote.voterUserId === voter && vote.choice === "APPROVE"),
      )
    )
      throw new ConflictException("Approved plan consent evidence is invalid");
    if (
      (await this.evidence(database, group, payload.roundNumber)).evidenceHash !==
      payload.evidenceHash
    )
      throw new ConflictException("Round plan financial evidence changed");
    return { group, decision, payload };
  }
  async read(actor: string, reference: string, number: number, context: RefundContext) {
    if (!Number.isSafeInteger(number) || number < 1)
      throw new BadRequestException("Invalid reconciliation round");
    return this.transaction(async (database) => {
      const group = await this.group(database, actor, reference, context, true);
      const row = await database.tontineDecision.findFirst({
        where: {
          tontineId: group.id,
          type: ROUND_REPLAN_TYPE,
          payload: { path: ["roundNumber"], equals: number },
        },
        orderBy: { createdAt: "desc" },
      });
      if (row === null) return null;
      const result = this.present(row);
      if (
        result.payload.countryCode !== context.countryCode ||
        result.payload.environment !== context.environment ||
        result.payload.currencyCode !== group.currencyCode
      )
        throw new ConflictException("Reconciliation context changed");
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.round_replan.viewed",
          details: { decisionReference: row.publicReference },
        },
      });
      return {
        ...result,
        status: row.status === "VOTING" && row.expiresAt <= new Date() ? "EXPIRED" : row.status,
      };
    });
  }
  async propose(
    actor: string,
    reference: string,
    number: number,
    input: RefundContext & {
      mode: "DEFER" | "REDUCED_PAYOUT";
      newDueAt?: string;
      note: string;
      expiresAt: string;
      expectedEvidenceHash: string;
    },
  ) {
    const expiresAt = new Date(input.expiresAt);
    if (
      !Number.isFinite(expiresAt.getTime()) ||
      expiresAt <= new Date() ||
      !/^[a-f0-9]{64}$/.test(input.expectedEvidenceHash)
    )
      throw new BadRequestException("Invalid reconciliation expiry or evidence");
    return this.transaction(async (database) => {
      const group = await this.group(database, actor, reference, input, true);
      if (group.members.some((item) => item.userId === actor))
        throw new UnauthorizedException("Reconciliation proposal requires an independent operator");
      const evidence = await this.evidence(database, group, number);
      if (evidence.evidenceHash !== input.expectedEvidenceHash)
        throw new ConflictException("Reconciliation evidence changed since preview");
      let payload;
      try {
        payload = buildRoundReplan(evidence, input, new Date());
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error ? error.message : "Invalid reconciliation proposal",
        );
      }
      await this.dateOrder(database, group.id, payload);
      const existing = await database.tontineDecision.findFirst({
        where: {
          tontineId: group.id,
          type: ROUND_REPLAN_TYPE,
          status: { in: ["VOTING", "APPROVED"] },
          payload: { path: ["roundNumber"], equals: number },
        },
      });
      if (existing !== null) {
        if (
          payoutSnapshotHash(existing.payload) !== payoutSnapshotHash(payload) ||
          existing.expiresAt.getTime() !== expiresAt.getTime() ||
          existing.proposedByUserId !== actor
        )
          throw new ConflictException("A different reconciliation proposal already exists");
        return this.present(existing);
      }
      const decision = await database.tontineDecision.create({
        data: {
          tontineId: group.id,
          publicReference: `tnd_${randomUUID().replaceAll("-", "")}`,
          type: ROUND_REPLAN_TYPE,
          status: "VOTING",
          proposedByUserId: actor,
          payload: { ...payload },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: group.members.map((item) => item.userId),
            requiredApprovals: group.members.length,
          },
          expiresAt,
        },
      });
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.round_replan.proposed",
          details: {
            decisionReference: decision.publicReference,
            snapshotHash: payload.snapshotHash,
            roundNumber: number,
          },
        },
      });
      await this.notify(database, actor, reference, decision.publicReference, group, "VOTING");
      return this.present(decision);
    });
  }
  private present(decision: {
    publicReference: string;
    status: string;
    payload: unknown;
    expiresAt: Date;
  }) {
    return {
      publicReference: decision.publicReference,
      status: decision.status,
      payload: parseRoundReplan(decision.payload),
      expiresAt: decision.expiresAt,
      executionAvailable: false,
      requiresNewPayoutReviews: true,
    };
  }
  async vote(
    actor: string,
    reference: string,
    decisionReference: string,
    input: RefundContext & {
      choice: "APPROVE" | "REJECT" | "ABSTAIN";
      expectedSnapshotHash: string;
    },
  ) {
    if (
      !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(decisionReference) ||
      !["APPROVE", "REJECT", "ABSTAIN"].includes(input.choice) ||
      !/^[a-f0-9]{64}$/.test(input.expectedSnapshotHash)
    )
      throw new BadRequestException("Invalid reconciliation vote");
    return this.transaction(async (database) => {
      const group = await this.group(database, actor, reference, input, false);
      const decision = await database.tontineDecision.findFirst({
        where: { tontineId: group.id, publicReference: decisionReference, type: ROUND_REPLAN_TYPE },
      });
      if (decision === null) throw new UnauthorizedException("Reconciliation decision unavailable");
      const payload = parseRoundReplan(decision.payload);
      if (
        payload.snapshotHash !== input.expectedSnapshotHash ||
        payload.countryCode !== group.countryCode ||
        payload.environment !== group.environment ||
        payload.currencyCode !== group.currencyCode
      )
        throw new ConflictException("Reconciliation proposal changed since confirmation");
      if (decision.status !== "VOTING")
        throw new ConflictException("Reconciliation vote is closed");
      if (decision.expiresAt <= new Date()) {
        const changed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING" },
          data: { status: "EXPIRED" },
        });
        if (changed.count !== 1)
          throw new ConflictException("Reconciliation finalized concurrently");
        await database.tontineAudit.create({
          data: {
            tontineId: group.id,
            actorUserId: actor,
            action: "tontine.round_replan.expired",
            details: { decisionReference },
          },
        });
        return { ...this.present(decision), status: "EXPIRED" };
      }
      let voters;
      try {
        voters = assertRoundReplanElectorate(
          decision.quorumRule,
          group.members.map((item) => item.userId),
        );
      } catch {
        throw new ConflictException("Reconciliation electorate changed");
      }
      if (!voters.includes(actor))
        throw new UnauthorizedException("Reconciliation voter unavailable");
      await database.tontineDecisionVote.upsert({
        where: { decisionId_voterUserId: { decisionId: decision.id, voterUserId: actor } },
        create: { decisionId: decision.id, voterUserId: actor, choice: input.choice },
        update: { choice: input.choice },
      });
      const votes = await database.tontineDecisionVote.findMany({
        where: { decisionId: decision.id },
        select: { voterUserId: true, choice: true },
      });
      if (
        votes.length > voters.length ||
        votes.some((item) => !voters.includes(item.voterUserId)) ||
        new Set(votes.map((item) => item.voterUserId)).size !== votes.length
      )
        throw new ConflictException("Invalid reconciliation votes");
      const complete = votes.length === voters.length;
      const approved = complete && votes.every((item) => item.choice === "APPROVE");
      if (approved) await this.dateOrder(database, group.id, payload);
      if (approved && payload.mode === "DEFER" && new Date(payload.newDueAt ?? "") <= new Date())
        throw new ConflictException("Proposed deferred date is no longer in the future");
      if (
        approved &&
        (await this.evidence(database, group, payload.roundNumber)).evidenceHash !==
          payload.evidenceHash
      )
        throw new ConflictException("Financial reconciliation evidence changed before approval");
      const status = !complete ? "VOTING" : approved ? "APPROVED" : "REJECTED";
      if (status !== "VOTING") {
        const changed = await database.tontineDecision.updateMany({
          where: { id: decision.id, status: "VOTING", expiresAt: { gt: new Date() } },
          data: { status, ...(approved ? { approvedAt: new Date() } : {}) },
        });
        if (changed.count !== 1)
          throw new ConflictException("Reconciliation finalized concurrently");
        await this.notify(database, actor, reference, decisionReference, group, status);
      }
      await database.tontineAudit.create({
        data: {
          tontineId: group.id,
          actorUserId: actor,
          action: "tontine.round_replan.voted",
          details: {
            decisionReference,
            snapshotHash: payload.snapshotHash,
            choice: input.choice,
            status,
          },
        },
      });
      return { ...this.present(decision), status };
    });
  }
  private async notify(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    decision: string,
    group: Awaited<ReturnType<TontineRoundReplanService["group"]>>,
    status: string,
  ) {
    await Promise.all(
      group.members.map((member) =>
        this.notifications.createWithClient(
          database,
          {
            recipientUserId: member.userId,
            type: "tontine.round.replan",
            category: "INFORMATION",
            priority: "HIGH",
            sensitivity: "PRIVATE",
            title: "Plan du tour après remboursement",
            body:
              status === "VOTING"
                ? "Un report ou un montant réduit est proposé. Consultez les preuves et votez."
                : status === "APPROVED"
                  ? "Le plan a obtenu l’accord unanime. La distribution nécessite encore de nouvelles validations financières."
                  : "Le plan n’a pas obtenu l’accord unanime. Aucun changement financier n’a été exécuté.",
            locale: "fr-FR",
            countryCode: group.countryCode,
            environment: group.environment,
            idempotencyKey: `tontine-round-replan-${decision}-${status}-${member.userId}`,
            source: "tontine-governance",
            businessReference: reference,
            correlationId: decision,
            metadata: { decisionReference: decision, status, executionAvailable: false },
          },
          actor,
        ),
      ),
    );
  }
}
