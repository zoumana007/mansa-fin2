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
import { TontinePayoutService } from "./tontine-payout.service.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";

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
  ) {}
  private transaction<T>(run: (database: Prisma.TransactionClient) => Promise<T>) {
    return withSerializationRetry(() =>
      this.prisma.$transaction(run, { isolationLevel: "Serializable" }),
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
      await database.tontineAudit.create({
        data: {
          tontineId: instruction.tontineId,
          actorUserId: actor,
          action: "tontine.refund.viewed",
          details: { refundReference },
        },
      });
      return result;
    });
  }
  async prepare(
    actor: string,
    reference: string,
    contributionReference: string,
    input: PrepareRefundInput,
  ) {
    this.context(input);
    const note = this.note(input.note);
    if (
      typeof input.amount !== "string" ||
      typeof input.idempotencyKey !== "string" ||
      !/^[1-9]\d{0,18}$/.test(input.amount) ||
      !/^[A-Za-z0-9_.-]{8,150}$/.test(input.idempotencyKey)
    )
      throw new BadRequestException("Invalid refund amount or idempotency key");
    const requestHash = payoutSnapshotHash({
      actor,
      reference,
      contributionReference,
      amount: input.amount,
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
          operations.mode !== "MANUAL" ||
          operations.version !== 1 ||
          operations.automaticExecutionEnabled !== false)
      )
        throw new ConflictException("Manual refunds are not selected for this tontine");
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
      if (assessment.blockers.some((blocker) => !["REFUND_EXECUTION_NOT_IMPLEMENTED", "FUND_RELEASE_AUTHORIZATION_REQUIRED"].includes(blocker)))
        throw new ConflictException("Refund requires a separate financial or succession review");
      const reserved = await database.tontineRefundInstruction.aggregate({
        where: { contributionId: contribution.id, status: { not: "REJECTED" } },
        _sum: { amount: true },
      });
      if (
        BigInt(input.amount) + (reserved._sum.amount ?? 0n) >
        BigInt(assessment.amounts.principal)
      )
        throw new ConflictException("Refund instructions exceed the verified principal");
      const snapshot = {
        version: 1,
        amount: input.amount,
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
          amount: BigInt(input.amount),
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
