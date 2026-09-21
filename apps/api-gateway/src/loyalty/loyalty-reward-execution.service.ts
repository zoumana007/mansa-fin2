import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";

import { PrismaService } from "../database/prisma.service.js";
import { evaluateRewardRule, type RewardConditions, type RewardFormula } from "./loyalty-reward-evaluator.js";

/** Internal-only entry point. A caller must supply an already completed Payment;
 * this service deliberately exposes no client-facing reward-grant endpoint. */
@Injectable()
export class LoyaltyRewardExecutionService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluateCompletedPayment(paymentId: string, programId: string, ruleVersionId: string) {
    return this.prisma.$transaction(async (database) => {
      const payment = await database.payment.findUnique({
        where: { id: paymentId },
        select: { amount: true, completedAt: true, countryCode: true, currencyCode: true, id: true, initiatedByUserId: true, ledgerTransaction: { select: { status: true } }, status: true, type: true },
      });
      if (payment === null) throw new NotFoundException("Payment not found");
      if (payment.status !== "COMPLETED" || payment.completedAt === null || payment.ledgerTransaction?.status !== "POSTED")
        throw new ConflictException("Only a completed, posted payment can be evaluated for rewards");
      const version = await database.loyaltyRewardRuleVersion.findFirst({
        where: { id: ruleVersionId, status: "ACTIVE", rule: { programId, status: "ACTIVE" } }, include: { rule: true },
      });
      if (version === null) throw new ConflictException("Active reward rule version not found");
      const program = await database.loyaltyProgram.findFirst({ where: { id: programId, status: "ACTIVE", countryCode: payment.countryCode } });
      if (program === null) throw new ConflictException("Active matching loyalty program not found");
      const membership = await database.loyaltyMembership.findFirst({ where: { programId, userId: payment.initiatedByUserId, status: "ACTIVE" } });
      if (membership === null) throw new ConflictException("Active loyalty membership not found");
      const outcome = evaluateRewardRule(
        { amount: payment.amount, channel: "PAYMENT", countryCode: payment.countryCode, currency: payment.currencyCode, isRefunded: false, occurredAt: payment.completedAt, paymentType: payment.type },
        version.conditions as unknown as RewardConditions,
        version.formula as unknown as RewardFormula,
        version.maximumPoints,
      );
      const idempotencyKey = `payment:${payment.id}:rule:${version.id}`;
      const event = await database.loyaltyRewardEvent.upsert({
        where: { programId_idempotencyKey: { programId, idempotencyKey } },
        create: { evaluation: { eligible: outcome.eligible, points: outcome.points.toString(), reason: outcome.reason } as Prisma.InputJsonValue, idempotencyKey, membershipId: membership.id, programId, ruleVersionId: version.id, sourceReference: payment.id, status: outcome.eligible ? "GRANTED" : "EVALUATED", userId: payment.initiatedByUserId, ...(outcome.eligible ? { grantedAt: new Date() } : {}) },
        update: {},
      });
      if (!outcome.eligible) return { event, points: "0" };
      const entry = await database.loyaltyPointLedgerEntry.upsert({
        where: { programId_idempotencyKey: { programId, idempotencyKey } },
        create: { amount: outcome.points, idempotencyKey, membershipId: membership.id, programId, rewardEventId: event.id, sourceReference: payment.id, status: "POSTED", type: "EARN", userId: payment.initiatedByUserId },
        update: {},
      });
      await Promise.all([
        database.loyaltyAudit.create({ data: { action: "loyalty.reward.granted", entryId: entry.id, programId, details: { paymentId, ruleVersionId: version.id } } }),
        database.accessAudit.create({ data: { action: "loyalty.reward.granted", details: { paymentId, ruleVersionId: version.id }, targetId: event.id, targetType: "loyalty_reward_event" } }),
      ]);
      return { event, points: outcome.points.toString() };
    }, { isolationLevel: "Serializable" });
  }
}
