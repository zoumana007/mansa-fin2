import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import type { Prisma } from "../generated/prisma/client.js";
import { NotificationService } from "../notification/notification.service.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { assertTontinePayoutPosting } from "./tontine-payout-ledger-entries.js";
import type { Snapshot } from "./tontine-payout.service.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontineReducedPayoutSettlementService } from "./tontine-reduced-payout-settlement.service.js";
import { TontineRefundSettlementService } from "./tontine-refund-settlement.service.js";
import { assertRoundReplanElectorate } from "./tontine-round-replan-policy.js";

export interface CompletionContext {
  countryCode: string;
  environment: string;
}
export function completionMode(policy: unknown): "MANUAL" | "AUTOMATIC" {
  if (policy === null) return "MANUAL";
  if (typeof policy !== "object" || Array.isArray(policy))
    throw new ConflictException("Invalid completion policy");
  if (!("completionOperations" in policy)) return "MANUAL";
  const value = policy.completionOperations;
  if (
    typeof value !== "object" ||
    value === null ||
    !("version" in value) ||
    value.version !== 1 ||
    !("mode" in value) ||
    !["MANUAL", "AUTOMATIC"].includes(String(value.mode))
  )
    throw new ConflictException("Invalid completion policy");
  return value.mode as "MANUAL" | "AUTOMATIC";
}

/** Natural completion only. No payment, waiver, cancellation or history rewrite. */
@Injectable()
export class TontineCompletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly reduced: TontineReducedPayoutSettlementService,
    private readonly refunds: TontineRefundSettlementService,
  ) {}
  private async authorize(
    db: Prisma.TransactionClient,
    actor: string,
    context: CompletionContext,
    permission: string,
  ) {
    if (
      !actor ||
      !/^[A-Z]{2}$/.test(context.countryCode) ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment)
    )
      throw new BadRequestException("Invalid completion context");
    const now = new Date();
    if (
      (await db.roleAssignment.findFirst({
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
          role: { status: "ACTIVE", permissions: { some: { permission: { code: permission } } } },
          user: { status: "ACTIVE" },
        },
        select: { id: true },
      })) === null
    )
      throw new UnauthorizedException("Completion operator permission unavailable");
  }
  private async load(db: Prisma.TransactionClient, reference: string, context: CompletionContext) {
    if (!/^tnt_[A-Za-z0-9_-]{1,96}$/.test(reference))
      throw new BadRequestException("Invalid tontine reference");
    const group = await db.tontine.findFirst({
      where: {
        publicReference: reference,
        countryCode: context.countryCode,
        environment: context.environment,
      },
    });
    if (!group) throw new UnauthorizedException("Completion dossier unavailable");
    return group;
  }
  async configure(
    actor: string,
    reference: string,
    context: CompletionContext,
    mode: "MANUAL" | "AUTOMATIC",
    note: string,
  ) {
    if (
      !["MANUAL", "AUTOMATIC"].includes(mode) ||
      typeof note !== "string" ||
      note.trim().length < 3 ||
      note.length > 500
    )
      throw new BadRequestException("Completion mode and reason required");
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (db) => {
          await this.authorize(db, actor, context, TONTINE_PERMISSIONS.completionConfigure);
          const group = await this.load(db, reference, context);
          if (!["DRAFT", "ACTIVE", "PAUSED"].includes(group.status))
            throw new ConflictException("Completion configuration is unavailable in this state");
          completionMode(group.governancePolicy);
          const selection = { version: 1, mode };
          await db.tontine.update({
            where: { id: group.id },
            data: {
              governancePolicy: {
                ...(group.governancePolicy as Record<string, Prisma.InputJsonValue> | null),
                completionOperations: selection,
              },
            },
          });
          await db.tontineAudit.create({
            data: {
              tontineId: group.id,
              actorUserId: actor,
              action: "tontine.completion.mode_configured",
              details: { selection, note: note.trim(), ...context },
            },
          });
          return selection;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
  private async readiness(
    db: Prisma.TransactionClient,
    group: Awaited<ReturnType<TontineCompletionService["load"]>>,
  ) {
    const blockers: string[] = [];
    const reconciledRefunds = new Set<string>();
    const consumedRefundDecisions = new Set<string>();
    const rounds = await db.tontineRound.findMany({
      where: { tontineId: group.id },
      orderBy: { roundNumber: "asc" },
      include: {
        contributions: true,
        payout: { include: { ledgerTransaction: { include: { entries: true } } } },
      },
    });
    const shares = await db.tontineParticipationShare.findMany({
      where: { tontineId: group.id, status: { not: "CANCELLED" } },
      select: { id: true, status: true },
    });
    const members = await db.tontineMember.findMany({
      where: { tontineId: group.id, status: "ACTIVE" },
      select: { id: true, userId: true },
    });
    const expected = shares.length || members.length;
    if (
      shares.length === 0 &&
      (new Set(rounds.map((round) => round.beneficiaryMemberId)).size !== members.length ||
        rounds.some((round) => !members.some((member) => member.id === round.beneficiaryMemberId)))
    )
      blockers.push("CALENDAR_INCOMPLETE");
    if (
      expected === 0 ||
      rounds.length !== expected ||
      rounds.some((round, index) => round.roundNumber !== index + 1) ||
      shares.some((share) => share.status !== "ACTIVE") ||
      (shares.length > 0 &&
        (new Set(rounds.map((round) => round.beneficiaryParticipationShareId)).size !==
          shares.length ||
          rounds.some(
            (round) => !shares.some((share) => share.id === round.beneficiaryParticipationShareId),
          )))
    )
      blockers.push("CALENDAR_INCOMPLETE");
    if (
      rounds.some(
        (round) =>
          round.payoutStatus !== "PAID" ||
          round.dueAt > new Date() ||
          round.contributions.length === 0 ||
          round.contributions.some(
            (item) => item.status !== "CONFIRMED" || !item.ledgerTransactionId,
          ) ||
          round.confirmedGrossAmount !== round.expectedGrossAmount ||
          round.contributions.reduce((sum, item) => sum + item.amountBase, 0n) !==
            round.confirmedGrossAmount,
      )
    )
      blockers.push("ROUND_NOT_SETTLED");
    for (const round of rounds) {
      for (const contribution of round.contributions) {
        const posting =
          contribution.ledgerTransactionId === null
            ? null
            : await db.ledgerTransaction.findUnique({
                where: { id: contribution.ledgerTransactionId },
                include: { entries: true },
              });
        if (
          posting?.status !== "POSTED" ||
          posting.type !== "TONTINE_CONTRIBUTION" ||
          posting.businessReference !== contribution.publicReference ||
          posting.countryCode !== group.countryCode ||
          posting.environment !== group.environment ||
          posting.currencyCode !== group.currencyCode ||
          !contribution.confirmedAt ||
          posting.entries.some(
            (entry) =>
              entry.status !== "POSTED" ||
              entry.currencyCode !== group.currencyCode ||
              entry.amount <= 0n,
          ) ||
          posting.entries.reduce(
            (sum, entry) => sum + (entry.direction === "CREDIT" ? entry.amount : -entry.amount),
            0n,
          ) !== 0n ||
          posting.entries
            .filter(
              (entry) =>
                entry.accountId === group.collectionLedgerAccountId && entry.direction === "CREDIT",
            )
            .reduce((sum, entry) => sum + entry.amount, 0n) !== contribution.amountBase
        )
          blockers.push("CONTRIBUTION_PROOF_INVALID");
      }
      const payout = round.payout;
      const reducedSettlement = await db.tontineReducedPayoutSettlement.findUnique({
        where: { roundId: round.id },
        select: { id: true },
      });
      if (reducedSettlement !== null) {
        try {
          const reduced = await this.reduced.verifiedRoundCompletionWithClient(
            db,
            group.publicReference,
            round.id,
            contextOf(group),
          );
          if (!reduced || BigInt(reduced.originalGross) !== round.confirmedGrossAmount)
            throw new Error("Reduced gross mismatch");
          const refunds = await this.refunds.verifiedRoundRefundsWithClient(
            db,
            group.id,
            round.roundNumber,
            contextOf(group),
          );
          if (
            refunds.reduce((sum, refund) => sum + BigInt(refund.amount), 0n) !==
              BigInt(reduced.refundedPrincipal) ||
            BigInt(reduced.remainingGross) + BigInt(reduced.refundedPrincipal) !==
              round.confirmedGrossAmount
          )
            throw new Error("Refund principal mismatch");
          const decision = await db.tontineDecision.findUniqueOrThrow({
            where: { id: reduced.decisionId },
            include: { votes: true },
          });
          const voters = assertRoundReplanElectorate(
            decision.quorumRule,
            decision.votes.map((vote) => vote.voterUserId),
          );
          if (
            decision.status !== "EXECUTED" ||
            voters.some(
              (voter) =>
                !decision.votes.some(
                  (vote) => vote.voterUserId === voter && vote.choice === "APPROVE",
                ),
            )
          )
            throw new Error("Reduced consent mismatch");
          for (const refund of refunds) {
            const consentId = await this.verifyPaidRefund(db, group, round.roundNumber, refund);
            reconciledRefunds.add(refund.refundReference);
            consumedRefundDecisions.add(consentId);
          }
        } catch {
          blockers.push("REDUCED_RECONCILIATION_INVALID");
        }
        continue;
      }
      if (
        !payout?.ledgerTransaction ||
        !payout.paidAt ||
        payout.status !== "PAID" ||
        !group.collectionLedgerAccountId
      ) {
        blockers.push("PAYOUT_PROOF_MISSING");
        continue;
      }
      try {
        if (payoutSnapshotHash(payout.snapshot) !== payout.snapshotHash)
          throw new Error("snapshot mismatch");
        if (
          typeof payout.snapshot !== "object" ||
          payout.snapshot === null ||
          !("version" in payout.snapshot) ||
          (payout.snapshot.version !== 1 &&
            payout.snapshot.version !== 2 &&
            payout.snapshot.version !== 3)
        )
          throw new Error("snapshot version mismatch");
        const snapshot = payout.snapshot as unknown as Snapshot;
        if (
          BigInt(snapshot.amounts.gross) !== round.confirmedGrossAmount ||
          !payout.ledgerTransaction.createdByUserId
        )
          throw new Error("snapshot mismatch");
        assertTontinePayoutPosting(
          snapshot,
          group.collectionLedgerAccountId,
          payout.ledgerTransaction,
          {
            reference: payout.publicReference,
            actor: payout.ledgerTransaction.createdByUserId,
            paidAt: payout.paidAt,
            ...contextOf(group),
          },
        );
      } catch {
        blockers.push("PAYOUT_PROOF_INVALID");
      }
    }
    await this.collectionBlockers(db, group, blockers);
    await this.dossierBlockers(db, group.id, reconciledRefunds, consumedRefundDecisions, blockers);
    return { blockers: [...new Set(blockers)], roundCount: rounds.length, members };
  }
  private async verifyPaidRefund(
    db: Prisma.TransactionClient,
    group: Awaited<ReturnType<TontineCompletionService["load"]>>,
    roundNumber: number,
    refund: Awaited<
      ReturnType<TontineRefundSettlementService["verifiedRoundRefundsWithClient"]>
    >[number],
  ) {
    const instruction = await db.tontineRefundInstruction.findUniqueOrThrow({
      where: { publicReference: refund.refundReference },
      include: { settlement: { include: { decision: { include: { votes: true } } } } },
    });
    const settlement = instruction.settlement;
    if (settlement?.status !== "PAID") throw new Error("Refund not paid");
    const consent = settlement.decision;
    const payload = consent.payload;
    const approvedVoters = assertRoundReplanElectorate(
      consent.quorumRule,
      consent.votes.map((vote) => vote.voterUserId),
    );
    if (
      consent.tontineId !== group.id ||
      consent.type !== "REFUND_FUND_RELEASE" ||
      !["APPROVED", "EXECUTED"].includes(consent.status) ||
      approvedVoters.some(
        (voter) =>
          !consent.votes.some((vote) => vote.voterUserId === voter && vote.choice === "APPROVE"),
      ) ||
      typeof payload !== "object" ||
      payload === null ||
      Array.isArray(payload) ||
      payload.refundReference !== refund.refundReference ||
      payload.snapshotHash !== refund.snapshotHash ||
      payload.amount !== refund.amount ||
      payload.sourceRoundNumber !== roundNumber ||
      payload.countryCode !== group.countryCode ||
      payload.environment !== group.environment ||
      payload.currencyCode !== group.currencyCode
    )
      throw new Error("Paid refund consent mismatch");
    const entries = await db.ledgerEntry.findMany({
      where: { accountId: settlement.reserveAccountId, status: "POSTED" },
      select: { direction: true, amount: true },
    });
    if (
      entries.reduce(
        (sum, entry) => sum + (entry.direction === "CREDIT" ? entry.amount : -entry.amount),
        0n,
      ) !== 0n
    )
      throw new Error("Refund reserve not empty");
    return consent.id;
  }
  private async collectionBlockers(
    db: Prisma.TransactionClient,
    group: Awaited<ReturnType<TontineCompletionService["load"]>>,
    blockers: string[],
  ) {
    if (!group.collectionLedgerAccountId) blockers.push("COLLECTION_ACCOUNT_MISSING");
    else {
      const account = await db.ledgerAccount.findUnique({
        where: { id: group.collectionLedgerAccountId },
      });
      const entries = await db.ledgerEntry.findMany({
        where: { accountId: group.collectionLedgerAccountId, status: "POSTED" },
        select: { direction: true, amount: true },
      });
      if (
        account?.countryCode !== group.countryCode ||
        account.environment !== group.environment ||
        account.currencyCode !== group.currencyCode ||
        account.subtype !== "TONTINE_COLLECTION"
      )
        blockers.push("COLLECTION_ACCOUNT_INVALID");
      if (
        entries.reduce(
          (sum, entry) => sum + (entry.direction === "CREDIT" ? entry.amount : -entry.amount),
          0n,
        ) !== 0n
      )
        blockers.push("COLLECTION_NOT_ZERO");
    }
  }
  private async dossierBlockers(
    db: Prisma.TransactionClient,
    tontineId: string,
    reconciledRefunds: Set<string>,
    consumedRefundDecisions: Set<string>,
    blockers: string[],
  ) {
    const pending = await Promise.all([
      db.tontineDispute.count({ where: { tontineId, status: { not: "FINAL" } } }),
      db.tontineMemberIncident.count({ where: { tontineId, status: { not: "CLOSED" } } }),
      db.tontineExitRequest.count({ where: { tontineId, status: "PENDING" } }),
      db.tontineDecision.count({
        where: {
          tontineId,
          status: { in: ["PROPOSED", "VOTING", "APPROVED"] },
          id: { notIn: [...consumedRefundDecisions] },
        },
      }),
      db.tontineRefundInstruction.count({
        where: {
          tontineId,
          status: { not: "REJECTED" },
          publicReference: { notIn: [...reconciledRefunds] },
        },
      }),
    ]);
    if (pending.some((count) => count > 0)) blockers.push("OPEN_DOSSIERS");
  }
  private async cancellationReadiness(
    db: Prisma.TransactionClient,
    group: Awaited<ReturnType<TontineCompletionService["load"]>>,
  ) {
    const blockers: string[] = [];
    const members = await db.tontineMember.findMany({
      where: { tontineId: group.id, status: "ACTIVE" },
      select: { userId: true, receivedTurnAt: true },
    });
    const vote = await db.tontineDecision.findFirst({
      where: { tontineId: group.id, type: "LIFECYCLE_CANCEL", status: "EXECUTED" },
      orderBy: { createdAt: "desc" },
      include: { votes: true },
    });
    try {
      if (!vote) throw new Error("No cancellation vote");
      const voters = assertRoundReplanElectorate(
        vote.quorumRule,
        members.map((member) => member.userId),
      );
      if (
        typeof vote.payload !== "object" ||
        vote.payload === null ||
        Array.isArray(vote.payload) ||
        vote.payload.action !== "CANCEL" ||
        vote.payload.targetStatus !== "CANCEL_PENDING" ||
        vote.votes.length !== voters.length ||
        voters.some(
          (voter) =>
            !vote.votes.some((item) => item.voterUserId === voter && item.choice === "APPROVE"),
        )
      )
        throw new Error("Cancellation consent unavailable");
    } catch {
      blockers.push("CANCELLATION_CONSENT_INVALID");
    }
    const paidRounds = await db.tontineRound.count({
      where: {
        tontineId: group.id,
        payoutStatus: { notIn: ["NOT_READY", "BLOCKED", "CANCELLED"] },
      },
    });
    const payouts = await db.tontinePayout.count({
      where: {
        round: { tontineId: group.id },
        OR: [
          { status: { notIn: ["BLOCKED", "CANCELLED"] } },
          { ledgerTransactionId: { not: null } },
          { paidAt: { not: null } },
        ],
      },
    });
    const reduced = await db.tontineReducedPayoutSettlement.count({
      where: { round: { tontineId: group.id } },
    });
    const previousBeneficiaries = await db.tontineMember.count({
      where: { tontineId: group.id, receivedTurnAt: { not: null } },
    });
    if (
      paidRounds > 0 ||
      payouts > 0 ||
      reduced > 0 ||
      previousBeneficiaries > 0 ||
      members.some((member) => member.receivedTurnAt !== null)
    )
      blockers.push("PAYOUT_OR_COMMITMENT_EXISTS");
    const rounds = await db.tontineRound.findMany({
      where: { tontineId: group.id },
      include: { contributions: true },
    });
    const refunded = new Set<string>(),
      consumed = new Set<string>();
    for (const round of rounds) {
      const confirmed = round.contributions.filter((item) => item.status === "CONFIRMED");
      if (
        round.contributions.some(
          (item) =>
            item.status !== "CONFIRMED" &&
            (item.status !== "EXPECTED" ||
              item.ledgerTransactionId !== null ||
              item.paymentIntentReference !== null),
        ) ||
        confirmed.reduce((sum, item) => sum + item.amountBase, 0n) !== round.confirmedGrossAmount
      )
        blockers.push("CONTRIBUTION_REQUIRES_RECONCILIATION");
      if (confirmed.length === 0) continue;
      try {
        const refunds = await this.refunds.verifiedRoundRefundsWithClient(
          db,
          group.id,
          round.roundNumber,
          contextOf(group),
        );
        const sums = new Map<string, bigint>();
        for (const refund of refunds) {
          consumed.add(await this.verifyPaidRefund(db, group, round.roundNumber, refund));
          refunded.add(refund.refundReference);
          sums.set(
            refund.contributionReference,
            (sums.get(refund.contributionReference) ?? 0n) + BigInt(refund.amount),
          );
        }
        if (
          sums.size !== confirmed.length ||
          confirmed.some(
            (item) =>
              !item.ledgerTransactionId ||
              item.confirmedAt === null ||
              sums.get(item.publicReference) !== item.amountBase,
          )
        )
          throw new Error("Principal not fully refunded");
      } catch {
        blockers.push("PRINCIPAL_NOT_FULLY_REFUNDED");
      }
    }
    await this.collectionBlockers(db, group, blockers);
    await this.dossierBlockers(db, group.id, refunded, consumed, blockers);
    return { blockers: [...new Set(blockers)], roundCount: rounds.length, members };
  }
  private async archiveReadiness(
    db: Prisma.TransactionClient,
    group: Awaited<ReturnType<TontineCompletionService["load"]>>,
  ) {
    let source: string = group.status;
    if (source === "ARCHIVED") {
      const archive = await db.tontineAudit.findFirst({
        where: { tontineId: group.id, action: "tontine.archived" },
      });
      const details = archive?.details;
      source =
        typeof details === "object" &&
        details !== null &&
        !Array.isArray(details) &&
        typeof details.from === "string"
          ? details.from
          : "UNKNOWN";
    }
    if (source !== "COMPLETED" && source !== "CANCELLED")
      return { blockers: ["VERIFIED_TERMINAL_STATE_REQUIRED"], roundCount: 0, members: [] };
    const proof = await db.tontineAudit.findFirst({
      where: {
        tontineId: group.id,
        action: source === "COMPLETED" ? "tontine.completed" : "tontine.cancelled",
      },
    });
    const result =
      source === "COMPLETED"
        ? await this.readiness(db, group)
        : await this.cancellationReadiness(db, group);
    if (!proof) result.blockers.push("TERMINAL_PROOF_MISSING");
    return result;
  }
  async inspectTerminal(
    actor: string,
    reference: string,
    context: CompletionContext,
    action: "CANCELLATION" | "ARCHIVE",
  ) {
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (db) => {
          await this.authorize(
            db,
            actor,
            context,
            action === "CANCELLATION"
              ? TONTINE_PERMISSIONS.cancellationExecute
              : TONTINE_PERMISSIONS.archiveExecute,
          );
          const group = await this.load(db, reference, context);
          const result =
            action === "CANCELLATION"
              ? await this.cancellationReadiness(db, group)
              : await this.archiveReadiness(db, group);
          if (action === "CANCELLATION" && !["CANCEL_PENDING", "CANCELLED"].includes(group.status))
            result.blockers.push("CANCEL_PENDING_REQUIRED");
          return {
            publicReference: reference,
            status: group.status,
            mode: "MANUAL" as const,
            blockers: result.blockers,
            roundCount: result.roundCount,
          };
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
  async terminal(
    actor: string,
    reference: string,
    context: CompletionContext,
    action: "CANCELLATION" | "ARCHIVE",
    note: string,
  ) {
    if (typeof note !== "string" || note.trim().length < 3 || note.length > 500)
      throw new BadRequestException("Terminal operation reason required");
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (db) => {
          await this.authorize(
            db,
            actor,
            context,
            action === "CANCELLATION"
              ? TONTINE_PERMISSIONS.cancellationExecute
              : TONTINE_PERMISSIONS.archiveExecute,
          );
          const group = await this.load(db, reference, context);
          const target = action === "CANCELLATION" ? "CANCELLED" : "ARCHIVED";
          const event = action === "CANCELLATION" ? "tontine.cancelled" : "tontine.archived";
          const result =
            action === "CANCELLATION"
              ? await this.cancellationReadiness(db, group)
              : await this.archiveReadiness(db, group);
          if (result.blockers.length > 0)
            throw new ConflictException({
              message: "Terminal verification blocked",
              blockers: result.blockers,
            });
          if (group.status === target) {
            const audit = await db.tontineAudit.findFirst({
              where: { tontineId: group.id, action: event },
              orderBy: { createdAt: "asc" },
            });
            if (!audit) throw new ConflictException("Terminal proof missing");
            return { publicReference: reference, status: target, recordedAt: audit.createdAt };
          }
          if (
            (action === "CANCELLATION" && group.status !== "CANCEL_PENDING") ||
            (action === "ARCHIVE" && !["COMPLETED", "CANCELLED"].includes(group.status))
          )
            throw new ConflictException("Terminal transition unavailable");
          const claim = await db.tontine.updateMany({
            where: { id: group.id, status: group.status },
            data: { status: target },
          });
          if (claim.count !== 1)
            throw new ConflictException("Terminal transition changed concurrently");
          const now = new Date();
          await db.tontineAudit.create({
            data: {
              tontineId: group.id,
              actorUserId: actor,
              action: event,
              createdAt: now,
              details: {
                from: group.status,
                to: target,
                note: note.trim(),
                recordedAt: now.toISOString(),
                countryCode: group.countryCode,
                environment: group.environment,
              },
            },
          });
          for (const member of result.members)
            await this.notifications.createWithClient(
              db,
              {
                recipientUserId: member.userId,
                type: event,
                category: "INFORMATION",
                priority: "NORMAL",
                sensitivity: "PRIVATE",
                title: target === "CANCELLED" ? "Tontine annulée" : "Tontine archivée",
                body: "L’historique et les reçus restent disponibles. Aucun mouvement d’argent n’est effectué par cette action.",
                locale: "fr-FR",
                countryCode: group.countryCode,
                environment: group.environment,
                idempotencyKey: `${event}-${group.id}-${member.userId}`,
                source: "tontine-terminal",
                businessReference: reference,
              },
              actor,
            );
          return { publicReference: reference, status: target, recordedAt: now };
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
  async inspect(actor: string, reference: string, context: CompletionContext) {
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (db) => {
          await this.authorize(db, actor, context, TONTINE_PERMISSIONS.completionExecute);
          const group = await this.load(db, reference, context);
          const result = await this.readiness(db, group);
          return {
            publicReference: reference,
            status: group.status,
            mode: completionMode(group.governancePolicy),
            blockers: result.blockers,
            roundCount: result.roundCount,
          };
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
  async complete(
    actor: string,
    reference: string,
    context: CompletionContext,
    mode: "MANUAL" | "AUTOMATIC",
    note: string,
  ) {
    if (
      !["MANUAL", "AUTOMATIC"].includes(mode) ||
      typeof note !== "string" ||
      note.trim().length < 3 ||
      note.length > 500
    )
      throw new BadRequestException("Completion reason required");
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (db) => {
          await this.authorize(db, actor, context, TONTINE_PERMISSIONS.completionExecute);
          const group = await this.load(db, reference, context);
          if (group.status === "COMPLETED") {
            const audit = await db.tontineAudit.findFirst({
              where: { tontineId: group.id, action: "tontine.completed" },
              orderBy: { createdAt: "asc" },
            });
            if (!audit) throw new ConflictException("Completion proof missing");
            return {
              publicReference: reference,
              status: "COMPLETED" as const,
              completedAt: audit.createdAt,
            };
          }
          if (group.status !== "ACTIVE" || completionMode(group.governancePolicy) !== mode)
            throw new ConflictException("Completion mode or lifecycle unavailable");
          const result = await this.readiness(db, group);
          if (result.blockers.length)
            throw new ConflictException({
              message: "Completion requires settled cycle",
              blockers: result.blockers,
            });
          const now = new Date();
          const claim = await db.tontine.updateMany({
            where: { id: group.id, status: "ACTIVE" },
            data: { status: "COMPLETED" },
          });
          if (claim.count !== 1) throw new ConflictException("Completion changed concurrently");
          await db.tontineAudit.create({
            data: {
              tontineId: group.id,
              actorUserId: actor,
              action: "tontine.completed",
              createdAt: now,
              details: {
                mode,
                note: note.trim(),
                roundCount: result.roundCount,
                completedAt: now.toISOString(),
                ...context,
              },
            },
          });
          for (const member of result.members)
            await this.notifications.createWithClient(
              db,
              {
                recipientUserId: member.userId,
                type: "tontine.completed",
                category: "INFORMATION",
                priority: "NORMAL",
                sensitivity: "PRIVATE",
                title: "Tontine terminée",
                body: "Tous les tours ont été réglés. Votre historique et vos reçus restent disponibles.",
                locale: "fr-FR",
                ...context,
                idempotencyKey: `tontine-completed-${group.id}-${member.userId}`,
                source: "tontine-completion",
                businessReference: reference,
              },
              actor,
            );
          return { publicReference: reference, status: "COMPLETED" as const, completedAt: now };
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
}
function contextOf(group: { countryCode: string; environment: string; currencyCode: string }) {
  return {
    countryCode: group.countryCode,
    environment: group.environment,
    currencyCode: group.currencyCode,
  };
}
