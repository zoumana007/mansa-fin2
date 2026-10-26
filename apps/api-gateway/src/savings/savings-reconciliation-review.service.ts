import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { Prisma } from "../generated/prisma/client.js";
import { isSerializationConflict } from "../database/serialization-retry.js";
import { SavingsReconciliationService } from "./savings-reconciliation.service.js";

export const SAVINGS_REVIEW_PERMISSIONS = {
  propose: "savings.reconciliation.propose",
  decide: "savings.reconciliation.decide",
} as const;

@Injectable()
export class SavingsReconciliationReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly diagnostics: SavingsReconciliationService,
  ) {}

  async get(id: string) {
    const review = await this.prisma.clientSavingsReconciliationReview.findUnique({
      where: { id },
    });
    if (review === null) throw new NotFoundException("Savings review not found");
    return review;
  }

  propose(kind: string, operationId: string, actor: string, reason: string) {
    const note = validateReason(reason);
    if (kind !== "WITHDRAWAL" && kind !== "RULE_RUN")
      throw new BadRequestException("Invalid savings review kind");
    return this.atomic(async (database) => {
      const captured = await this.capture(database, kind, operationId);
      if (!captured.diagnosis.requiresReview)
        throw new ConflictException("Savings operation does not require review");
      const target =
        kind === "WITHDRAWAL" ? { withdrawalRequestId: operationId } : { ruleRunId: operationId };
      const prior = await database.clientSavingsReconciliationReview.findFirst({
        where: { ...target, evidenceHash: captured.evidenceHash },
      });
      if (prior !== null) {
        if (prior.proposedByUserId !== actor || prior.proposalReason !== note)
          throw new ConflictException("This evidence already has a review");
        return prior;
      }
      const review = await database.clientSavingsReconciliationReview.create({
        data: {
          ...target,
          evidenceHash: captured.evidenceHash,
          diagnosis: captured.diagnosis,
          proposedByUserId: actor,
          proposalReason: note,
        },
      });
      await database.accessAudit.create({
        data: {
          actorUserId: actor,
          action: "savings.reconciliation.proposed",
          targetType: "savings_reconciliation_review",
          targetId: review.id,
          reason: note,
          newValue: { status: "OPEN", evidenceHash: captured.evidenceHash },
        },
      });
      return review;
    });
  }

  decide(id: string, actor: string, approved: boolean, reason: string) {
    const note = validateReason(reason);
    if (typeof approved !== "boolean")
      throw new BadRequestException("Explicit review decision required");
    return this.atomic(async (database) => {
      const review = await database.clientSavingsReconciliationReview.findUnique({ where: { id } });
      if (review === null) throw new NotFoundException("Savings review not found");
      if (review.proposedByUserId === actor)
        throw new ConflictException("Review maker cannot decide their own proposal");
      if (review.status !== "OPEN") throw new ConflictException("Savings review already decided");
      if (approved) {
        const kind = review.withdrawalRequestId !== null ? "WITHDRAWAL" : "RULE_RUN";
        const operationId = review.withdrawalRequestId ?? review.ruleRunId;
        if (operationId === null) throw new ConflictException("Savings review target missing");
        const captured = await this.capture(database, kind, operationId);
        if (!captured.diagnosis.requiresReview || captured.evidenceHash !== review.evidenceHash)
          throw new ConflictException("Savings evidence changed; a new review is required");
      }
      const status = approved ? "APPROVED" : "REJECTED";
      const changed = await database.clientSavingsReconciliationReview.updateMany({
        where: { id, status: "OPEN" },
        data: {
          status,
          reviewedByUserId: actor,
          reviewedAt: new Date(),
          reviewReason: note,
        },
      });
      if (changed.count !== 1) throw new ConflictException("Savings review changed concurrently");
      await database.accessAudit.create({
        data: {
          actorUserId: actor,
          action: `savings.reconciliation.${status.toLowerCase()}`,
          targetType: "savings_reconciliation_review",
          targetId: id,
          reason: note,
          previousValue: { status: "OPEN" },
          newValue: { status, evidenceHash: review.evidenceHash },
        },
      });
      return database.clientSavingsReconciliationReview.findUniqueOrThrow({ where: { id } });
    });
  }

  private capture(database: Prisma.TransactionClient, kind: "WITHDRAWAL" | "RULE_RUN", id: string) {
    return kind === "WITHDRAWAL"
      ? this.diagnostics.captureWithdrawal(database, id)
      : this.diagnostics.captureRuleRun(database, id);
  }

  private async atomic<T>(
    operation: (database: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        isSerializationConflict(error) ||
        (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      )
        throw new ConflictException("Savings review changed concurrently; reload before retrying");
      throw error;
    }
  }
}

function validateReason(value: string): string {
  if (typeof value !== "string" || value.trim().length < 5 || value.trim().length > 1000)
    throw new BadRequestException("Review reason must contain 5 to 1000 characters");
  return value.trim();
}
