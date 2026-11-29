import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";

import { PrismaService } from "../database/prisma.service.js";
import {
  evaluateRewardRule,
  type RewardConditions,
  type RewardFormula,
} from "./loyalty-reward-evaluator.js";

/** Internal-only entry point. A caller must supply an already completed Payment;
 * this service deliberately exposes no client-facing reward-grant endpoint. */
@Injectable()
export class LoyaltyRewardExecutionService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluateCompletedPayment(paymentId: string, programId: string, ruleVersionId: string) {
    return this.prisma.$transaction(
      async (database) => {
        const payment = await database.payment.findUnique({
          where: { id: paymentId },
          select: {
            amount: true,
            completedAt: true,
            countryCode: true,
            currencyCode: true,
            id: true,
            initiatedByUserId: true,
            ledgerTransaction: { select: { status: true } },
            status: true,
            type: true,
          },
        });
        if (payment === null) throw new NotFoundException("Payment not found");
        if (
          payment.status !== "COMPLETED" ||
          payment.completedAt === null ||
          payment.ledgerTransaction?.status !== "POSTED"
        )
          throw new ConflictException(
            "Only a completed, posted payment can be evaluated for rewards",
          );
        const version = await database.loyaltyRewardRuleVersion.findFirst({
          where: { id: ruleVersionId, status: "ACTIVE", rule: { programId, status: "ACTIVE" } },
          include: { campaign: { include: { budget: true } }, rule: true },
        });
        if (version === null) throw new ConflictException("Active reward rule version not found");
        const program = await database.loyaltyProgram.findFirst({
          where: { id: programId, status: "ACTIVE", countryCode: payment.countryCode },
        });
        if (program === null)
          throw new ConflictException("Active matching loyalty program not found");
        const membership = await database.loyaltyMembership.findFirst({
          where: { programId, userId: payment.initiatedByUserId, status: "ACTIVE" },
        });
        if (membership === null) throw new ConflictException("Active loyalty membership not found");
        const outcome = evaluateRewardRule(
          {
            amount: payment.amount,
            channel: "PAYMENT",
            countryCode: payment.countryCode,
            currency: payment.currencyCode,
            isRefunded: false,
            occurredAt: payment.completedAt,
            paymentType: payment.type,
          },
          version.conditions as unknown as RewardConditions,
          version.formula as unknown as RewardFormula,
          version.maximumPoints,
        );
        const idempotencyKey = `payment:${payment.id}:rule:${version.id}`;
        const existing = await database.loyaltyRewardEvent.findUnique({
          where: { programId_idempotencyKey: { programId, idempotencyKey } },
        });
        if (existing !== null) return { event: existing, points: "replayed" };
        if (outcome.eligible && version.campaignId !== null) {
          const campaign = version.campaign;
          const now = new Date();
          if (
            campaign?.status !== "ACTIVE" ||
            campaign.budget === null ||
            (campaign.validFrom !== null && campaign.validFrom > now) ||
            (campaign.validUntil !== null && campaign.validUntil <= now)
          )
            throw new ConflictException("Reward campaign is unavailable");
          const reserved = await database.$queryRaw<{ id: string }[]>(Prisma.sql`
          UPDATE "loyalty_campaign_budgets"
          SET "consumed_points" = "consumed_points" + ${outcome.points},
              "version" = "version" + 1,
              "updated_at" = CURRENT_TIMESTAMP
          WHERE "campaign_id" = ${campaign.id}
            AND "consumed_points" + ${outcome.points} <= "maximum_points"
          RETURNING "id"
        `);
          if (reserved.length !== 1)
            throw new ConflictException("Reward campaign budget is exhausted");
        }
        const event = await database.loyaltyRewardEvent.upsert({
          where: { programId_idempotencyKey: { programId, idempotencyKey } },
          create: {
            evaluation: {
              eligible: outcome.eligible,
              points: outcome.points.toString(),
              reason: outcome.reason,
            },
            idempotencyKey,
            membershipId: membership.id,
            programId,
            ruleVersionId: version.id,
            sourceReference: payment.id,
            status: outcome.eligible ? "GRANTED" : "EVALUATED",
            userId: payment.initiatedByUserId,
            ...(outcome.eligible ? { grantedAt: new Date() } : {}),
          },
          update: {},
        });
        if (!outcome.eligible) return { event, points: "0" };
        const entry = await database.loyaltyPointLedgerEntry.upsert({
          where: { programId_idempotencyKey: { programId, idempotencyKey } },
          create: {
            amount: outcome.points,
            idempotencyKey,
            membershipId: membership.id,
            programId,
            rewardEventId: event.id,
            sourceReference: payment.id,
            status: "POSTED",
            type: "EARN",
            userId: payment.initiatedByUserId,
          },
          update: {},
        });
        await Promise.all([
          database.loyaltyAudit.create({
            data: {
              action: "loyalty.reward.granted",
              entryId: entry.id,
              programId,
              details: { paymentId, ruleVersionId: version.id },
            },
          }),
          database.accessAudit.create({
            data: {
              action: "loyalty.reward.granted",
              details: { paymentId, ruleVersionId: version.id },
              targetId: event.id,
              targetType: "loyalty_reward_event",
            },
          }),
        ]);
        return { event, points: outcome.points.toString() };
      },
      { isolationLevel: "Serializable" },
    );
  }

  /** Internal-only compensation path. It appends a negative point entry instead
   * of rewriting a historical grant, and is safe to replay after duplicate refund events. */
  async reverseRewardForReversedPayment(
    paymentId: string,
    programId: string,
    ruleVersionId: string,
  ) {
    return this.prisma.$transaction(
      async (database) => {
        const payment = await database.payment.findUnique({
          where: { id: paymentId },
          select: { id: true, initiatedByUserId: true, status: true },
        });
        if (payment === null) throw new NotFoundException("Payment not found");
        if (payment.status !== "REVERSED")
          throw new ConflictException("Only a reversed payment can reverse a reward");
        const event = await database.loyaltyRewardEvent.findFirst({
          where: {
            programId,
            ruleVersionId,
            sourceReference: payment.id,
            userId: payment.initiatedByUserId,
          },
        });
        if (event === null || event.status === "EVALUATED")
          return { reversed: false, reason: "no_granted_reward" };
        if (event.status === "REVERSED") return { reversed: false, reason: "already_reversed" };
        if (event.status !== "GRANTED")
          throw new ConflictException("Reward event cannot be reversed from its current state");
        const original = await database.loyaltyPointLedgerEntry.findFirst({
          where: { rewardEventId: event.id, status: "POSTED", type: "EARN" },
          orderBy: { createdAt: "asc" },
        });
        if (original === null)
          throw new ConflictException("Granted reward is missing its immutable point entry");
        const idempotencyKey = `reverse:payment:${payment.id}:rule:${ruleVersionId}`;
        const reversal = await database.loyaltyPointLedgerEntry.upsert({
          where: { programId_idempotencyKey: { programId, idempotencyKey } },
          create: {
            amount: -original.amount,
            idempotencyKey,
            membershipId: event.membershipId,
            originalEntryId: original.id,
            programId,
            rewardEventId: event.id,
            sourceReference: payment.id,
            status: "POSTED",
            type: "REVERSE",
            userId: payment.initiatedByUserId,
          },
          update: {},
        });
        await database.loyaltyRewardEvent.updateMany({
          where: { id: event.id, status: "GRANTED" },
          data: { reversedAt: new Date(), status: "REVERSED" },
        });
        await Promise.all([
          database.loyaltyAudit.create({
            data: {
              action: "loyalty.reward.reversed",
              entryId: reversal.id,
              programId,
              details: { paymentId, ruleVersionId },
            },
          }),
          database.accessAudit.create({
            data: {
              action: "loyalty.reward.reversed",
              details: { paymentId, ruleVersionId },
              targetId: event.id,
              targetType: "loyalty_reward_event",
            },
          }),
        ]);
        return {
          reversed: true,
          points: (-original.amount).toString(),
          reversalEntryId: reversal.id,
        };
      },
      { isolationLevel: "Serializable" },
    );
  }
}
