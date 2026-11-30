import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import type { RefundContext } from "./tontine-refund.service.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontineRoundReplanService } from "./tontine-round-replan.service.js";
import { TontinePayoutService } from "./tontine-payout.service.js";
import { requireExactTontineCredits } from "./tontine-exact-credit-guard.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { ROUND_REPLAN_TYPE, parseRoundReplan } from "./tontine-round-replan-policy.js";
import {
  buildReducedPayoutSnapshot,
  parseReducedPayoutSnapshot,
} from "./tontine-reduced-payout-policy.js";

const include = {
  decision: true,
  round: {
    include: {
      tontine: {
        select: {
          id: true,
          publicReference: true,
          countryCode: true,
          environment: true,
          currencyCode: true,
        },
      },
    },
  },
} as const;
type Preparation = Prisma.TontineReducedPayoutPreparationGetPayload<{ include: typeof include }>;
type Phase = "COMPLIANCE" | "FRAUD";
const permissions = {
  COMPLIANCE: TONTINE_PERMISSIONS.complianceReview,
  FRAUD: TONTINE_PERMISSIONS.fraudReview,
} as const;

/** Prepares and reviews only. No Ledger call, original payout update, round update or consent execution. */
@Injectable()
export class TontineReducedPayoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly replans: TontineRoundReplanService,
    private readonly payouts: TontinePayoutService,
  ) {}
  private transaction<T>(run: (database: Prisma.TransactionClient) => Promise<T>) {
    return withSerializationRetry(() =>
      this.prisma.$transaction(run, { isolationLevel: "Serializable" }),
    );
  }
  private async permission(
    database: Prisma.TransactionClient,
    actor: string,
    phase: Phase,
    context: RefundContext,
  ) {
    const now = new Date();
    if (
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
            permissions: { some: { permission: { code: permissions[phase] } } },
          },
          user: { status: "ACTIVE" },
        },
        select: { id: true },
      })) === null
    )
      throw new UnauthorizedException("Reduced payout operator permission unavailable");
  }
  private async authorize(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    phase: Phase,
    context: RefundContext,
  ) {
    if (
      !actor ||
      !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(reference) ||
      typeof context.environment !== "string" ||
      !/^[A-Z]{2}$/.test(context.countryCode) ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment) ||
      !["COMPLIANCE", "FRAUD"].includes(phase)
    )
      throw new BadRequestException("Invalid reduced payout context");
    const schema = await database.$queryRaw<
      { available: boolean }[]
    >`SELECT to_regprocedure('public.protect_tontine_reduced_preparation()') IS NOT NULL AS available`;
    if (schema.length !== 1 || schema[0]?.available !== true)
      throw new ConflictException("Reduced payout migration is required");
    await this.permission(database, actor, phase, context);
  }
  private reason(note: string) {
    if (typeof note !== "string" || note.trim().length < 3 || note.length > 500)
      throw new BadRequestException("Reduced payout reason is required");
    return note.trim();
  }
  private proof(row: Preparation, reference: string, context: RefundContext) {
    const snapshot = parseReducedPayoutSnapshot(row.snapshot, row.snapshotHash);
    const consent = parseRoundReplan(row.decision.payload);
    if (
      row.decision.type !== ROUND_REPLAN_TYPE ||
      row.decision.tontineId !== row.round.tontineId ||
      row.round.roundNumber !== snapshot.plan.roundNumber ||
      row.decision.publicReference !== snapshot.decisionReference ||
      consent.snapshotHash !== snapshot.plan.snapshotHash ||
      consent.mode !== "REDUCED_PAYOUT" ||
      snapshot.plan.countryCode !== context.countryCode ||
      snapshot.plan.environment !== context.environment ||
      snapshot.plan.currencyCode !== row.round.tontine.currencyCode ||
      row.round.tontine.publicReference !== reference ||
      row.round.tontine.countryCode !== context.countryCode ||
      row.round.tontine.environment !== context.environment ||
      !snapshot.excludedUserIds.includes(row.decision.proposedByUserId) ||
      !["PENDING_REVIEW", "APPROVED", "REJECTED"].includes(row.status)
    )
      throw new ConflictException("Reduced payout consent proof changed");
    const operators = [row.preparedByUserId, row.complianceReviewerId, row.fraudReviewerId].filter(
      (id): id is string => id !== null,
    );
    if (
      new Set(operators).size !== operators.length ||
      (snapshot.excludedUserIds.includes(row.preparedByUserId) &&
        row.preparedByUserId !== row.decision.proposedByUserId) ||
      [row.complianceReviewerId, row.fraudReviewerId].some(
        (id) => id !== null && snapshot.excludedUserIds.includes(id),
      ) ||
      (row.fraudReviewerId !== null && row.complianceReviewerId === null) ||
      (row.status === "APPROVED" &&
        (row.complianceReviewerId === null || row.fraudReviewerId === null))
    )
      throw new ConflictException("Reduced payout review evidence is inconsistent");
    return snapshot;
  }
  private present(row: Preparation, reference: string, context: RefundContext) {
    const snapshot = this.proof(row, reference, context);
    return {
      publicReference: row.publicReference,
      decisionReference: snapshot.decisionReference,
      decisionSnapshotHash: snapshot.plan.snapshotHash,
      countryCode: snapshot.plan.countryCode,
      environment: snapshot.plan.environment,
      status: row.status,
      version: snapshot.version,
      allocationPolicy:
        snapshot.payout.version === 3
          ? ("EXACT_FRACTIONAL_V1" as const)
          : snapshot.payout.version === 2
            ? ("LARGEST_REMAINDER_V1" as const)
            : ("EXACT_V1" as const),
      roundNumber: snapshot.plan.roundNumber,
      originalGross: snapshot.plan.originalGross,
      refundedPrincipal: snapshot.plan.refundedPrincipal,
      remainingGross: snapshot.plan.remainingGross,
      currencyCode: snapshot.plan.currencyCode,
      snapshotHash: row.snapshotHash,
      originalPayoutReference: snapshot.originalPayout?.publicReference ?? null,
      complianceReviewed: row.complianceReviewerId !== null,
      fraudReviewed: row.fraudReviewerId !== null,
      amounts: {
        gross: snapshot.payout.amounts.gross,
        fee: snapshot.payout.amounts.fee,
        tax: snapshot.payout.amounts.tax,
        commission: snapshot.payout.amounts.commission,
        net: snapshot.payout.amounts.net,
        allocations: snapshot.payout.amounts.allocations.map((item) => ({
          memberId: item.memberId,
          allocationBps: item.allocationBps,
          amount: item.amount,
          ...(snapshot.payout.version === 3 ? { fractionalAtoms: item.fractionalAtoms } : {}),
        })),
      },
      moneyMoved: false,
      executionAvailable: row.status === "APPROVED",
    };
  }
  private async load(
    database: Prisma.TransactionClient,
    reference: string,
    preparationReference: string,
    context: RefundContext,
  ) {
    if (!/^tnrp_[A-Za-z0-9_-]{1,45}$/.test(preparationReference))
      throw new BadRequestException("Invalid reduced preparation reference");
    const row = await database.tontineReducedPayoutPreparation.findFirst({
      where: {
        publicReference: preparationReference,
        round: {
          tontine: {
            publicReference: reference,
            countryCode: context.countryCode,
            environment: context.environment,
          },
        },
      },
      include,
    });
    if (row === null) throw new UnauthorizedException("Reduced payout preparation unavailable");
    return { row, snapshot: this.proof(row, reference, context) };
  }
  /** Scoped immutable dossier in the settlement caller's transaction; never grants execution authority. */
  executionPreparationWithClient(
    database: Prisma.TransactionClient,
    reference: string,
    preparationReference: string,
    context: RefundContext,
  ) {
    return this.load(database, reference, preparationReference, context);
  }
  /** Read-only public projection; the caller must authorize its scoped execution/read route. */
  executionView(row: Preparation, reference: string, context: RefundContext) {
    return this.present(row, reference, context);
  }
  async readForDecision(
    actor: string,
    reference: string,
    decisionReference: string,
    context: RefundContext,
  ) {
    if (!/^tnd_[A-Za-z0-9_-]{1,45}$/.test(decisionReference))
      throw new BadRequestException("Invalid reduced consent reference");
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, "COMPLIANCE", context);
      const row = await database.tontineReducedPayoutPreparation.findFirst({
        where: {
          decision: { publicReference: decisionReference, type: ROUND_REPLAN_TYPE },
          round: {
            tontine: {
              publicReference: reference,
              countryCode: context.countryCode,
              environment: context.environment,
            },
          },
        },
        include,
      });
      if (row === null) return null;
      const result = this.present(row, reference, context);
      await this.audit(database, row, actor, "viewed", {});
      return result;
    });
  }
  async read(
    actor: string,
    reference: string,
    preparationReference: string,
    context: RefundContext,
    phase: Phase,
  ) {
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, phase, context);
      const { row } = await this.load(database, reference, preparationReference, context);
      await this.audit(database, row, actor, "viewed", {});
      return this.present(row, reference, context);
    });
  }
  async prepare(
    actor: string,
    reference: string,
    decisionReference: string,
    input: RefundContext & { expectedSnapshotHash: string; note: string },
  ) {
    const note = this.reason(input.note);
    if (
      !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(decisionReference) ||
      !/^[a-f0-9]{64}$/.test(input.expectedSnapshotHash)
    )
      throw new BadRequestException("Invalid reduced preparation intent");
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, "COMPLIANCE", input);
      const replay = await database.tontineReducedPayoutPreparation.findFirst({
        where: {
          decision: { publicReference: decisionReference, type: ROUND_REPLAN_TYPE },
          round: {
            tontine: {
              publicReference: reference,
              countryCode: input.countryCode,
              environment: input.environment,
            },
          },
        },
        include,
      });
      if (replay !== null) {
        const snapshot = this.proof(replay, reference, input);
        if (
          snapshot.plan.snapshotHash !== input.expectedSnapshotHash ||
          replay.preparedByUserId !== actor
        )
          throw new ConflictException("Reduced preparation replay differs from original intent");
        return this.present(replay, reference, input);
      }
      const live = await this.replans.approvedPlanWithClient(
        database,
        actor,
        reference,
        decisionReference,
        input,
        permissions.COMPLIANCE,
      );
      if (
        live.payload.mode !== "REDUCED_PAYOUT" ||
        live.payload.snapshotHash !== input.expectedSnapshotHash
      )
        throw new ConflictException("Displayed consent is not this reduced plan");
      if (live.group.members.some((member) => member.userId === actor))
        throw new UnauthorizedException("Reduced preparation requires an independent operator");
      const quote = await this.payouts.reducedQuoteWithClient(
        database,
        reference,
        live.payload.roundNumber,
        BigInt(live.payload.originalGross),
        BigInt(live.payload.remainingGross),
      );
      requireExactTontineCredits(quote.snapshot.amounts, quote.snapshot.version);
      const snapshot = buildReducedPayoutSnapshot(
        decisionReference,
        live.payload,
        quote.snapshot,
        quote.originalPayout,
        [live.decision.proposedByUserId, ...live.group.members.map((member) => member.userId)],
      );
      const row = await database.tontineReducedPayoutPreparation.create({
        data: {
          publicReference: `tnrp_${randomUUID().replaceAll("-", "")}`,
          decisionId: live.decision.id,
          roundId: quote.roundId,
          preparedByUserId: actor,
          snapshot: JSON.parse(JSON.stringify(snapshot)) as Prisma.InputJsonObject,
          snapshotHash: payoutSnapshotHash(snapshot),
        },
        include,
      });
      await this.audit(database, row, actor, "prepared", { note });
      return this.present(row, reference, input);
    });
  }
  async review(
    actor: string,
    reference: string,
    preparationReference: string,
    phase: Phase,
    input: RefundContext & { expectedSnapshotHash: string; approve: boolean; note: string },
  ) {
    const note = this.reason(input.note);
    if (
      !["COMPLIANCE", "FRAUD"].includes(phase) ||
      typeof input.approve !== "boolean" ||
      !/^[a-f0-9]{64}$/.test(input.expectedSnapshotHash)
    )
      throw new BadRequestException("Invalid reduced review");
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, phase, input);
      const { row, snapshot } = await this.load(database, reference, preparationReference, input);
      if (
        snapshot.excludedUserIds.includes(actor) ||
        [row.preparedByUserId, row.complianceReviewerId, row.fraudReviewerId].includes(actor)
      )
        throw new UnauthorizedException("Reduced payout requires independent reviewers");
      if (
        row.snapshotHash !== input.expectedSnapshotHash ||
        row.status !== "PENDING_REVIEW" ||
        (phase === "COMPLIANCE"
          ? row.complianceReviewerId !== null
          : row.fraudReviewerId !== null || row.complianceReviewerId === null)
      )
        throw new ConflictException("Reduced payout review is stale or out of order");
      if (input.approve) {
        requireExactTontineCredits(snapshot.payout.amounts, snapshot.payout.version);
        const live = await this.replans.approvedPlanWithClient(
          database,
          actor,
          reference,
          snapshot.decisionReference,
          input,
          permissions[phase],
        );
        if (
          live.payload.snapshotHash !== snapshot.plan.snapshotHash ||
          payoutSnapshotHash(
            [
              ...new Set([
                live.decision.proposedByUserId,
                ...live.group.members.map((member) => member.userId),
              ]),
            ].sort(),
          ) !== payoutSnapshotHash(snapshot.excludedUserIds)
        )
          throw new ConflictException("Reduced consent electorate changed");
        const quote = await this.payouts.reducedQuoteWithClient(
          database,
          reference,
          live.payload.roundNumber,
          BigInt(live.payload.originalGross),
          BigInt(live.payload.remainingGross),
          snapshot.payout.version,
        );
        if (
          quote.roundId !== row.roundId ||
          payoutSnapshotHash(quote.snapshot) !== payoutSnapshotHash(snapshot.payout) ||
          payoutSnapshotHash(quote.originalPayout) !== payoutSnapshotHash(snapshot.originalPayout)
        )
          throw new ConflictException("Reduced payout pricing or destinations changed");
        if (phase === "FRAUD") {
          const reviewer = row.complianceReviewerId;
          if (reviewer === null) throw new ConflictException("New compliance review required");
          await this.permission(database, reviewer, "COMPLIANCE", input);
          if (
            (await database.tontineAudit.findFirst({
              where: {
                tontineId: row.round.tontineId,
                actorUserId: reviewer,
                action: "tontine.reduced_payout.reviewed",
                AND: [
                  { details: { path: ["preparationReference"], equals: row.publicReference } },
                  { details: { path: ["snapshotHash"], equals: row.snapshotHash } },
                  { details: { path: ["phase"], equals: "COMPLIANCE" } },
                  { details: { path: ["approve"], equals: true } },
                ],
              },
              select: { id: true },
            })) === null
          )
            throw new ConflictException("New compliance review evidence missing");
        }
      }
      const changed = await database.tontineReducedPayoutPreparation.updateMany({
        where: {
          id: row.id,
          status: "PENDING_REVIEW",
          snapshotHash: row.snapshotHash,
          complianceReviewerId: row.complianceReviewerId,
          fraudReviewerId: row.fraudReviewerId,
        },
        data: {
          status: !input.approve ? "REJECTED" : phase === "FRAUD" ? "APPROVED" : "PENDING_REVIEW",
          ...(phase === "COMPLIANCE"
            ? { complianceReviewerId: actor }
            : { fraudReviewerId: actor }),
        },
      });
      if (changed.count !== 1)
        throw new ConflictException("Reduced payout review changed concurrently");
      await this.audit(database, row, actor, "reviewed", { phase, approve: input.approve, note });
      const updated = await database.tontineReducedPayoutPreparation.findUnique({
        where: { id: row.id },
        include,
      });
      if (updated === null)
        throw new ConflictException("Reduced payout review cannot be confirmed");
      return this.present(updated, reference, input);
    });
  }
  private async audit(
    database: Prisma.TransactionClient,
    row: Preparation,
    actor: string,
    action: string,
    details: Prisma.InputJsonObject,
  ) {
    await database.tontineAudit.create({
      data: {
        tontineId: row.round.tontineId,
        actorUserId: actor,
        action: `tontine.reduced_payout.${action}`,
        details: {
          preparationReference: row.publicReference,
          snapshotHash: row.snapshotHash,
          ...details,
        },
      },
    });
  }
}
