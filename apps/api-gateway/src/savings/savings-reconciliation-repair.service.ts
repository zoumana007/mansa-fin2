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
import { nextSavingsRuleOccurrence } from "./savings-rule-calendar.js";

export const SAVINGS_REPAIR_PERMISSION = "savings.reconciliation.execute";

/** Reconcile workflow metadata only. Intentionally has no Ledger posting dependency. */
@Injectable()
export class SavingsReconciliationRepairService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly diagnostics: SavingsReconciliationService,
  ) {}

  async get(reviewId: string) {
    const receipt = await this.prisma.clientSavingsReconciliationResolution.findUnique({
      where: { reviewId },
    });
    if (receipt === null) throw new NotFoundException("Savings resolution not found");
    return receipt;
  }

  execute(reviewId: string, actor: string, reason: string) {
    if (typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 1000)
      throw new BadRequestException("Repair reason must contain 5 to 1000 characters");
    const note = reason.trim();
    return this.atomic(async (database) => {
      const review = await database.clientSavingsReconciliationReview.findUnique({
        where: { id: reviewId },
      });
      if (review === null) throw new NotFoundException("Savings review not found");
      const prior = await database.clientSavingsReconciliationResolution.findUnique({
        where: { reviewId },
      });
      if (prior !== null) {
        if (prior.executedByUserId !== actor || prior.reason !== note)
          throw new ConflictException("Savings repair already executed with another intent");
        return prior;
      }
      if (
        review.status !== "APPROVED" ||
        review.reviewedAt === null ||
        review.reviewedByUserId === null ||
        review.proposedByUserId === actor
      )
        throw new ConflictException("Approved independent savings review required");
      const operationId = review.withdrawalRequestId ?? review.ruleRunId;
      if (operationId === null) throw new ConflictException("Savings repair target missing");
      const captured =
        review.withdrawalRequestId !== null
          ? await this.diagnostics.captureWithdrawal(database, review.withdrawalRequestId)
          : await this.diagnostics.captureRuleRun(database, operationId);
      if (
        captured.evidenceHash !== review.evidenceHash ||
        captured.diagnosis.proof !== "CONFIRMED" ||
        !captured.diagnosis.requiresReview ||
        captured.postingId === null ||
        captured.postedAt === null
      )
        throw new ConflictException("Savings repair requires unchanged confirmed Ledger evidence");
      // Reversals/derived transactions need separate investigation, never metadata-only repair.
      if (
        (await database.ledgerTransaction.findFirst({
          where: { parentId: captured.postingId },
          select: { id: true },
        })) !== null
      )
        throw new ConflictException(
          "Savings posting has related transactions requiring investigation",
        );
      if (review.withdrawalRequestId !== null)
        await this.repairWithdrawal(
          database,
          review.withdrawalRequestId,
          captured.postingId,
          captured.postedAt,
          review.reviewedAt,
        );
      else await this.repairRule(database, operationId, captured.postingId, captured.postedAt);
      const after =
        review.withdrawalRequestId !== null
          ? await this.diagnostics.captureWithdrawal(database, review.withdrawalRequestId)
          : await this.diagnostics.captureRuleRun(database, operationId);
      if (
        after.diagnosis.proof !== "CONFIRMED" ||
        !after.diagnosis.ledgerLinked ||
        after.diagnosis.requiresReview
      )
        throw new ConflictException("Savings repair did not restore a consistent workflow");
      const receipt = await database.clientSavingsReconciliationResolution.create({
        data: {
          reviewId,
          ledgerTransactionId: captured.postingId,
          executedByUserId: actor,
          reason: note,
          beforeEvidenceHash: captured.evidenceHash,
          afterEvidenceHash: after.evidenceHash,
          outcome: { ...after.diagnosis, metadataRepaired: true, moneyMoved: false },
        },
      });
      await database.accessAudit.create({
        data: {
          actorUserId: actor,
          action: "savings.reconciliation.repaired",
          targetType: "savings_reconciliation_review",
          targetId: reviewId,
          reason: note,
          previousValue: captured.diagnosis,
          newValue: { ...after.diagnosis, resolutionId: receipt.id, moneyMoved: false },
        },
      });
      return receipt;
    });
  }

  private async repairWithdrawal(
    database: Prisma.TransactionClient,
    id: string,
    postingId: string,
    postedAt: Date,
    approvedAt: Date,
  ) {
    const request = await database.clientSavingsVaultWithdrawalRequest.findUniqueOrThrow({
      where: { id },
    });
    if (
      !["PENDING", "APPROVED", "EXECUTED"].includes(request.status) ||
      (request.ledgerTransactionId !== null && request.ledgerTransactionId !== postingId)
    )
      throw new ConflictException("Savings withdrawal state cannot be repaired automatically");
    const changed = await database.clientSavingsVaultWithdrawalRequest.updateMany({
      where: {
        id,
        status: request.status,
        ledgerTransactionId: request.ledgerTransactionId,
      },
      data: {
        status: "EXECUTED",
        ledgerTransactionId: postingId,
        executedAt: request.executedAt ?? postedAt,
        decidedAt: request.decidedAt ?? approvedAt,
      },
    });
    if (changed.count !== 1) throw new ConflictException("Savings withdrawal changed concurrently");
  }

  private async repairRule(
    database: Prisma.TransactionClient,
    id: string,
    postingId: string,
    postedAt: Date,
  ) {
    const run = await database.clientSavingsRuleRun.findUniqueOrThrow({
      where: { id },
      include: { rule: true },
    });
    const { rule } = run;
    if (
      rule.status !== "PAUSED" ||
      rule.nextExecutionAt.getTime() !== run.scheduledAt.getTime() ||
      (run.ledgerTransactionId !== null && run.ledgerTransactionId !== postingId) ||
      (rule.endsAt !== null && run.scheduledAt > rule.endsAt) ||
      (rule.maxOccurrences !== null && rule.completedOccurrences >= rule.maxOccurrences)
    )
      throw new ConflictException("Savings calendar state requires further investigation");
    // Bound work and prove the prior count rather than guessing or incrementing it blindly.
    const history = await database.clientSavingsRuleRun.findMany({
      where: { ruleId: rule.id },
      orderBy: { scheduledAt: "asc" },
      take: 101,
    });
    const previous = history.filter((item) => item.id !== id);
    if (
      history.length > 100 ||
      previous.length !== rule.completedOccurrences ||
      previous.some((item) => item.scheduledAt >= run.scheduledAt || item.status !== "COMPLETED")
    )
      throw new ConflictException("Savings occurrence count cannot be proven");
    for (const item of previous) {
      const proof = await this.diagnostics.captureRuleRun(database, item.id);
      if (
        proof.diagnosis.proof !== "CONFIRMED" ||
        !proof.diagnosis.ledgerLinked ||
        (await database.ledgerTransaction.findFirst({
          where: { parentId: proof.postingId },
          select: { id: true },
        })) !== null
      )
        throw new ConflictException("Savings historical occurrence is not proven");
    }
    const anchor = history[0]?.scheduledAt;
    if (anchor === undefined) throw new ConflictException("Savings calendar anchor missing");
    const next = nextSavingsRuleOccurrence(rule, run.scheduledAt, anchor);
    const claimed = await database.clientSavingsRule.updateMany({
      where: {
        id: rule.id,
        status: "PAUSED",
        nextExecutionAt: run.scheduledAt,
        completedOccurrences: rule.completedOccurrences,
      },
      data: {
        completedOccurrences: { increment: 1 },
        nextExecutionAt: next ?? run.scheduledAt,
        status: next === null ? "COMPLETED" : "PAUSED",
        failureAttempts: 0,
      },
    });
    if (claimed.count !== 1) throw new ConflictException("Savings rule changed concurrently");
    const completed = await database.clientSavingsRuleRun.updateMany({
      where: {
        id,
        status: run.status,
        ledgerTransactionId: run.ledgerTransactionId,
      },
      data: {
        status: "COMPLETED",
        ledgerTransactionId: postingId,
        completedAt: run.completedAt ?? postedAt,
        failureCode: null,
        failureMessage: null,
      },
    });
    if (completed.count !== 1)
      throw new ConflictException("Savings occurrence changed concurrently");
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
        throw new ConflictException("Savings repair changed concurrently; reload before retrying");
      throw error;
    }
  }
}
