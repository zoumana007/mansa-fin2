import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { TontinePayoutStatus } from "../generated/prisma/enums.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import { NotificationService } from "../notification/notification.service.js";
import type { RefundContext } from "./tontine-refund.service.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontineRoundReplanService } from "./tontine-round-replan.service.js";
import {
  buildDeferredRoundSnapshot,
  parseDeferredRoundSnapshot,
} from "./tontine-deferred-round-policy.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { parseRoundReplan, ROUND_REPLAN_TYPE } from "./tontine-round-replan-policy.js";
const include = {
  decision: true,
  round: {
    include: {
      tontine: {
        select: { id: true, publicReference: true, countryCode: true, environment: true },
      },
    },
  },
} as const;
type Application = Prisma.TontineDeferredRoundApplicationGetPayload<{ include: typeof include }>;
export type DeferredPhase = "COMPLIANCE" | "FRAUD" | "EXECUTION";
const permissions = {
  COMPLIANCE: TONTINE_PERMISSIONS.complianceReview,
  FRAUD: TONTINE_PERMISSIONS.fraudReview,
  EXECUTION: TONTINE_PERMISSIONS.deferredRoundApply,
} as const;

/** Applies a collectively approved date change only. Never posts Ledger or rewrites payout/contribution history. */
@Injectable()
export class TontineDeferredRoundService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly replans: TontineRoundReplanService,
    private readonly notifications: NotificationService,
  ) {}
  private transaction<T>(run: (database: Prisma.TransactionClient) => Promise<T>) {
    return withSerializationRetry(() =>
      this.prisma.$transaction(run, { isolationLevel: "Serializable" }),
    );
  }
  private async authorize(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    context: RefundContext,
    phase: DeferredPhase,
  ) {
    if (
      !actor ||
      !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(reference) ||
      typeof context.environment !== "string" ||
      !/^[A-Z]{2}$/.test(context.countryCode) ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment) ||
      !["COMPLIANCE", "FRAUD", "EXECUTION"].includes(phase)
    )
      throw new BadRequestException("Invalid deferred round context");
    const schema = await database.$queryRaw<
      { available: boolean }[]
    >`SELECT to_regclass('public.tontine_deferred_round_applications') IS NOT NULL AS available`;
    if (schema.length !== 1 || schema[0]?.available !== true)
      throw new ConflictException("Deferred round migration is required");
    await this.permission(database, actor, permissions[phase], context);
  }
  private async permission(
    database: Prisma.TransactionClient,
    actor: string,
    code: string,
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
          role: { status: "ACTIVE", permissions: { some: { permission: { code } } } },
          user: { status: "ACTIVE" },
        },
        select: { id: true },
      })) === null
    )
      throw new UnauthorizedException("Deferred round operator permission unavailable");
  }
  private note(note: string) {
    if (typeof note !== "string" || note.trim().length < 3 || note.length > 500)
      throw new BadRequestException("Deferred round reason is required");
    return note.trim();
  }
  private async load(
    database: Prisma.TransactionClient,
    reference: string,
    applicationReference: string,
    context: RefundContext,
  ) {
    if (!/^tnda_[A-Za-z0-9_-]{1,45}$/.test(applicationReference))
      throw new BadRequestException("Invalid application reference");
    const row = await database.tontineDeferredRoundApplication.findFirst({
      where: {
        publicReference: applicationReference,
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
    if (row === null) throw new UnauthorizedException("Deferred round application unavailable");
    const snapshot = parseDeferredRoundSnapshot(row.snapshot, row.snapshotHash);
    const consent = parseRoundReplan(row.decision.payload);
    if (
      row.decision.type !== ROUND_REPLAN_TYPE ||
      row.decision.tontineId !== row.round.tontineId ||
      row.round.roundNumber !== snapshot.roundNumber ||
      row.decision.publicReference !== snapshot.decisionReference ||
      consent.mode !== "DEFER" ||
      consent.snapshotHash !== snapshot.decisionSnapshotHash ||
      snapshot.countryCode !== context.countryCode ||
      snapshot.environment !== context.environment ||
      row.round.tontine.publicReference !== reference ||
      row.round.tontine.countryCode !== context.countryCode ||
      row.round.tontine.environment !== context.environment ||
      snapshot.currencyCode !== consent.currencyCode ||
      snapshot.newDueAt !== consent.newDueAt ||
      snapshot.previousDueAt !== consent.previousDueAt ||
      snapshot.originalGross !== consent.originalGross ||
      snapshot.remainingGross !== consent.remainingGross ||
      snapshot.refundedPrincipal !== consent.refundedPrincipal
    )
      throw new ConflictException("Deferred round consent proof changed");
    return { row, snapshot };
  }
  private present(row: Application) {
    const snapshot = parseDeferredRoundSnapshot(row.snapshot, row.snapshotHash);
    if (!["PENDING_REVIEW", "APPROVED", "REJECTED", "APPLIED"].includes(row.status))
      throw new ConflictException("Invalid application state");
    const operators = [
      row.preparedByUserId,
      row.complianceReviewerId,
      row.fraudReviewerId,
      row.appliedByUserId,
    ].filter((id): id is string => id !== null);
    if (
      new Set(operators).size !== operators.length ||
      (snapshot.excludedUserIds.includes(row.preparedByUserId) &&
        row.preparedByUserId !== row.decision.proposedByUserId) ||
      [row.complianceReviewerId, row.fraudReviewerId, row.appliedByUserId].some(
        (id) => id !== null && snapshot.excludedUserIds.includes(id),
      ) ||
      (["APPROVED", "APPLIED"].includes(row.status) &&
        (row.complianceReviewerId === null || row.fraudReviewerId === null))
    )
      throw new ConflictException("Deferred operator evidence is inconsistent");
    if (
      row.status === "APPLIED" &&
      (row.appliedAt === null ||
        row.appliedByUserId === null ||
        row.decision.status !== "EXECUTED" ||
        row.complianceReviewerId === null ||
        row.fraudReviewerId === null)
    )
      throw new ConflictException("Applied date proof is incomplete");
    return {
      publicReference: row.publicReference,
      decisionReference: snapshot.decisionReference,
      status: row.status,
      roundNumber: snapshot.roundNumber,
      previousDueAt: snapshot.previousDueAt,
      newDueAt: snapshot.newDueAt,
      previousGraceEndsAt: snapshot.previousGraceEndsAt,
      newGraceEndsAt: snapshot.newGraceEndsAt,
      snapshotHash: row.snapshotHash,
      complianceReviewed: row.complianceReviewerId !== null,
      fraudReviewed: row.fraudReviewerId !== null,
      appliedAt: row.appliedAt,
      moneyMoved: false,
      payoutStillBlocked: true,
    };
  }
  async read(
    actor: string,
    reference: string,
    applicationReference: string,
    context: RefundContext,
    phase: DeferredPhase,
  ) {
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, context, phase);
      const { row } = await this.load(database, reference, applicationReference, context);
      await this.audit(database, row, actor, "viewed", {});
      return this.present(row);
    });
  }
  async readForDecision(
    actor: string,
    reference: string,
    decisionReference: string,
    context: RefundContext,
  ) {
    if (!/^tnd_[A-Za-z0-9_-]{1,45}$/.test(decisionReference))
      throw new BadRequestException("Invalid deferred consent reference");
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, context, "COMPLIANCE");
      const existing = await database.tontineDeferredRoundApplication.findFirst({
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
      if (existing === null) return null;
      const { row } = await this.load(database, reference, existing.publicReference, context);
      await this.audit(database, row, actor, "viewed", {});
      return this.present(row);
    });
  }
  async prepare(
    actor: string,
    reference: string,
    decisionReference: string,
    input: RefundContext & { expectedSnapshotHash: string; note: string },
  ) {
    const note = this.note(input.note);
    if (!/^[a-f0-9]{64}$/.test(input.expectedSnapshotHash))
      throw new BadRequestException("Invalid consent fingerprint");
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, input, "COMPLIANCE");
      const replay = await database.tontineDeferredRoundApplication.findFirst({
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
        const checked = await this.load(database, reference, replay.publicReference, input);
        if (
          checked.snapshot.decisionSnapshotHash !== input.expectedSnapshotHash ||
          checked.row.preparedByUserId !== actor
        )
          throw new ConflictException(
            "Deferred preparation replay differs from the original intent",
          );
        return this.present(checked.row);
      }
      const { group, decision, payload } = await this.replans.approvedPlanWithClient(
        database,
        actor,
        reference,
        decisionReference,
        input,
        permissions.COMPLIANCE,
      );
      if (payload.mode !== "DEFER" || payload.snapshotHash !== input.expectedSnapshotHash)
        throw new ConflictException("Displayed consent is not this deferred plan");
      if (group.members.some((member) => member.userId === actor))
        throw new UnauthorizedException("Deferred preparation requires an independent operator");
      const existing = await database.tontineDeferredRoundApplication.findUnique({
        where: { decisionId: decision.id },
        include,
      });
      if (existing !== null) return this.present(existing);
      const round = await database.tontineRound.findFirst({
        where: { tontineId: group.id, roundNumber: payload.roundNumber },
        select: { id: true, dueAt: true, graceEndsAt: true, payoutStatus: true },
      });
      if (round === null) throw new ConflictException("Deferred source round unavailable");
      const snapshot = buildDeferredRoundSnapshot(
        payload,
        decisionReference,
        round,
        [decision.proposedByUserId, ...group.members.map((member) => member.userId)],
        new Date(),
      );
      const row = await database.tontineDeferredRoundApplication.create({
        data: {
          publicReference: `tnda_${randomUUID().replaceAll("-", "")}`,
          decisionId: decision.id,
          roundId: round.id,
          preparedByUserId: actor,
          snapshot: { ...snapshot },
          snapshotHash: payoutSnapshotHash(snapshot),
        },
        include,
      });
      await this.audit(database, row, actor, "prepared", { note });
      return this.present(row);
    });
  }
  async review(
    actor: string,
    reference: string,
    applicationReference: string,
    phase: "COMPLIANCE" | "FRAUD",
    input: RefundContext & { expectedSnapshotHash: string; approve: boolean; note: string },
  ) {
    const note = this.note(input.note);
    if (!["COMPLIANCE", "FRAUD"].includes(phase) || typeof input.approve !== "boolean")
      throw new BadRequestException("Invalid deferred review");
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, input, phase);
      const { row, snapshot } = await this.load(database, reference, applicationReference, input);
      this.independent(row, snapshot.excludedUserIds, actor);
      if (
        row.snapshotHash !== input.expectedSnapshotHash ||
        row.status !== "PENDING_REVIEW" ||
        (phase === "COMPLIANCE"
          ? row.complianceReviewerId !== null
          : row.fraudReviewerId !== null || row.complianceReviewerId === null)
      )
        throw new ConflictException("Deferred review is stale or out of order");
      if (input.approve)
        await this.replans.approvedPlanWithClient(
          database,
          actor,
          reference,
          snapshot.decisionReference,
          input,
          permissions[phase],
        );
      const status = !input.approve
        ? "REJECTED"
        : phase === "FRAUD"
          ? "APPROVED"
          : "PENDING_REVIEW";
      const changed = await database.tontineDeferredRoundApplication.updateMany({
        where: {
          id: row.id,
          status: "PENDING_REVIEW",
          snapshotHash: row.snapshotHash,
          complianceReviewerId: row.complianceReviewerId,
          fraudReviewerId: row.fraudReviewerId,
        },
        data: {
          status,
          ...(phase === "COMPLIANCE"
            ? { complianceReviewerId: actor }
            : { fraudReviewerId: actor }),
        },
      });
      if (changed.count !== 1) throw new ConflictException("Deferred review changed concurrently");
      await this.audit(database, row, actor, "reviewed", { phase, approve: input.approve, note });
      const updated = await database.tontineDeferredRoundApplication.findUnique({
        where: { id: row.id },
        include,
      });
      if (updated === null) throw new ConflictException("Deferred review cannot be confirmed");
      return this.present(updated);
    });
  }
  private independent(row: Application, excluded: string[], actor: string) {
    if (
      excluded.includes(actor) ||
      [row.preparedByUserId, row.complianceReviewerId, row.fraudReviewerId].includes(actor)
    )
      throw new UnauthorizedException("Deferred application requires independent operators");
  }
  async apply(
    actor: string,
    reference: string,
    applicationReference: string,
    input: RefundContext & { expectedSnapshotHash: string; note: string },
  ) {
    const note = this.note(input.note);
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, input, "EXECUTION");
      const { row, snapshot } = await this.load(database, reference, applicationReference, input);
      if (input.expectedSnapshotHash !== row.snapshotHash)
        throw new ConflictException("Displayed deferred application changed");
      if (row.status === "APPLIED") return this.present(row);
      this.independent(row, snapshot.excludedUserIds, actor);
      if (
        row.status !== "APPROVED" ||
        row.complianceReviewerId === null ||
        row.fraudReviewerId === null ||
        row.complianceReviewerId === row.fraudReviewerId
      )
        throw new ConflictException("Deferred application requires two new reviews");
      const live = await this.replans.approvedPlanWithClient(
        database,
        actor,
        reference,
        snapshot.decisionReference,
        input,
        permissions.EXECUTION,
      );
      for (const [phase, reviewer] of [
        ["COMPLIANCE", row.complianceReviewerId],
        ["FRAUD", row.fraudReviewerId],
      ] as const) {
        await this.permission(database, reviewer, permissions[phase], input);
        if (
          snapshot.excludedUserIds.includes(reviewer) ||
          reviewer === row.preparedByUserId ||
          reviewer === actor
        )
          throw new ConflictException("Deferred reviewer independence changed");
        if (
          (await database.tontineAudit.findFirst({
            where: {
              tontineId: live.group.id,
              actorUserId: reviewer,
              action: "tontine.deferred_round.reviewed",
              AND: [
                { details: { path: ["applicationReference"], equals: row.publicReference } },
                { details: { path: ["snapshotHash"], equals: row.snapshotHash } },
                { details: { path: ["phase"], equals: phase } },
                { details: { path: ["approve"], equals: true } },
              ],
            },
            select: { id: true },
          })) === null
        )
          throw new ConflictException("New deferred review evidence is missing");
      }
      if (new Date(snapshot.newDueAt) <= new Date())
        throw new ConflictException("Deferred date is no longer in the future");
      const changed = await database.tontineRound.updateMany({
        where: {
          id: row.roundId,
          tontineId: live.group.id,
          dueAt: new Date(snapshot.previousDueAt),
          graceEndsAt:
            snapshot.previousGraceEndsAt === null ? null : new Date(snapshot.previousGraceEndsAt),
          payoutStatus: snapshot.originalPayoutStatus as TontinePayoutStatus,
          expectedGrossAmount: BigInt(snapshot.originalGross),
          confirmedGrossAmount: BigInt(snapshot.originalGross),
        },
        data: {
          dueAt: new Date(snapshot.newDueAt),
          graceEndsAt: snapshot.newGraceEndsAt === null ? null : new Date(snapshot.newGraceEndsAt),
          payoutStatus: "BLOCKED",
        },
      });
      if (changed.count !== 1) throw new ConflictException("Deferred round changed concurrently");
      const applied = await database.tontineDeferredRoundApplication.updateMany({
        where: { id: row.id, status: "APPROVED", snapshotHash: row.snapshotHash },
        data: { status: "APPLIED", appliedByUserId: actor, appliedAt: new Date() },
      });
      if (applied.count !== 1)
        throw new ConflictException("Deferred application changed concurrently");
      const consumed = await database.tontineDecision.updateMany({
        where: { id: row.decisionId, status: "APPROVED" },
        data: { status: "EXECUTED" },
      });
      if (consumed.count !== 1)
        throw new ConflictException("Deferred consent changed concurrently");
      await this.audit(database, row, actor, "applied", {
        note,
        previousDueAt: snapshot.previousDueAt,
        newDueAt: snapshot.newDueAt,
        moneyMoved: false,
      });
      await Promise.all(
        live.group.members.map((member) =>
          this.notifications.createWithClient(
            database,
            {
              recipientUserId: member.userId,
              type: "tontine.round.deferred",
              category: "INFORMATION",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Date du tour reportée",
              body: "Le report consenti a été appliqué après deux nouvelles validations. Aucun paiement n’a été effectué ; consultez la nouvelle date.",
              locale: "fr-FR",
              countryCode: input.countryCode,
              environment: input.environment,
              idempotencyKey: `tontine-deferred-${row.publicReference}-${member.userId}`,
              source: "tontine-governance",
              businessReference: reference,
              correlationId: row.publicReference,
              metadata: { applicationReference: row.publicReference, moneyMoved: false },
            },
            actor,
          ),
        ),
      );
      const updated = await database.tontineDeferredRoundApplication.findUnique({
        where: { id: row.id },
        include,
      });
      if (updated === null) throw new ConflictException("Deferred application cannot be confirmed");
      return this.present(updated);
    });
  }
  private async audit(
    database: Prisma.TransactionClient,
    row: Application,
    actor: string,
    action: string,
    details: Prisma.InputJsonObject,
  ) {
    await database.tontineAudit.create({
      data: {
        tontineId: row.round.tontineId,
        actorUserId: actor,
        action: `tontine.deferred_round.${action}`,
        details: {
          applicationReference: row.publicReference,
          snapshotHash: row.snapshotHash,
          ...details,
        },
      },
    });
  }
}
