import { createHash } from "node:crypto";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { CreatePayPricingRuleDto } from "./dto/pay-pricing.dto.js";

const stableHash = (input: CreatePayPricingRuleDto): string =>
  createHash("sha256")
    .update(JSON.stringify(input, Object.keys(input).sort()))
    .digest("hex");

@Injectable()
export class PayPricingService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    contextId: string,
    organizationId: string,
    environment: string,
    input: CreatePayPricingRuleDto,
    userId: string,
  ) {
    const hash = stableHash(input);
    const replay = await this.prisma.payPricingRule.findFirst({
      where: { organizationId, environment, idempotencyKey: input.idempotencyKey },
    });
    if (replay !== null) {
      if (replay.requestHash !== hash)
        throw new ConflictException("Idempotency key was already used with another request");
      return replay;
    }
    return this.prisma.$transaction(
      async (database) => {
        const context = await database.payOperatingContext.findFirst({
          where: { id: contextId, organizationId, environment },
        });
        if (context === null) throw new NotFoundException("Operating context not found");
        if (context.status === "RETIRED")
          throw new ConflictException("Operating context is retired");
        if (!context.allowedPaymentMethods.includes(input.method))
          throw new ConflictException("Payment method is not allowed by the operating context");
        const effectiveFrom = new Date(input.effectiveFrom);
        const effectiveTo = input.effectiveTo === undefined ? null : new Date(input.effectiveTo);
        const minimum =
          input.minimumFeeAmount === undefined ? null : BigInt(input.minimumFeeAmount);
        const maximum =
          input.maximumFeeAmount === undefined ? null : BigInt(input.maximumFeeAmount);
        if (effectiveTo !== null && effectiveTo <= effectiveFrom)
          throw new ConflictException("Pricing rule dates are invalid");
        if (minimum !== null && maximum !== null && minimum > maximum)
          throw new ConflictException("Pricing rule fee bounds are invalid");
        if (
          input.mansaCommissionBps + input.merchantCommissionBps + input.partnerCommissionBps >
          10000
        )
          throw new ConflictException("Commission allocation exceeds 100 percent");
        const latest = await database.payPricingRule.findFirst({
          where: { operatingContextId: contextId, method: input.method },
          orderBy: { version: "desc" },
          select: { version: true },
        });
        const created = await database.payPricingRule.create({
          data: {
            organizationId,
            operatingContextId: contextId,
            environment,
            method: input.method,
            version: (latest?.version ?? 0) + 1,
            fixedFeeAmount: BigInt(input.fixedFeeAmount),
            variableFeeBps: input.variableFeeBps,
            minimumFeeAmount: minimum,
            maximumFeeAmount: maximum,
            taxBps: input.taxBps,
            mansaCommissionBps: input.mansaCommissionBps,
            merchantCommissionBps: input.merchantCommissionBps,
            partnerCommissionBps: input.partnerCommissionBps,
            effectiveFrom,
            effectiveTo,
            idempotencyKey: input.idempotencyKey,
            requestHash: hash,
            reason: input.reason,
            createdByUserId: userId,
          },
        });
        await database.payFoundationAudit.create({
          data: {
            organizationId,
            environment,
            actorUserId: userId,
            action: "pay.pricing_rule.create",
            targetType: "PayPricingRule",
            targetId: created.id,
            reason: input.reason,
            newValue: { status: created.status, version: created.version, method: created.method },
          },
        });
        return created;
      },
      { isolationLevel: "Serializable" },
    );
  }

  submit(id: string, organizationId: string, environment: string, reason: string, userId: string) {
    return this.transition(id, organizationId, environment, "DRAFT", "IN_REVIEW", reason, userId);
  }
  approve(id: string, organizationId: string, environment: string, reason: string, userId: string) {
    return this.transition(
      id,
      organizationId,
      environment,
      "IN_REVIEW",
      "APPROVED",
      reason,
      userId,
    );
  }
  activate(
    id: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transition(id, organizationId, environment, "APPROVED", "ACTIVE", reason, userId);
  }
  retire(id: string, organizationId: string, environment: string, reason: string, userId: string) {
    return this.transition(id, organizationId, environment, undefined, "RETIRED", reason, userId);
  }

  private async transition(
    id: string,
    organizationId: string,
    environment: string,
    expected: "DRAFT" | "IN_REVIEW" | "APPROVED" | undefined,
    next: "IN_REVIEW" | "APPROVED" | "ACTIVE" | "RETIRED",
    reason: string,
    userId: string,
  ) {
    return this.prisma.$transaction(
      async (database) => {
        const rule = await database.payPricingRule.findFirst({
          where: { id, organizationId, environment },
        });
        if (rule === null) throw new NotFoundException("Pricing rule not found");
        if (rule.status === "RETIRED" && next === "RETIRED") return rule;
        if (expected !== undefined && rule.status !== expected)
          throw new ConflictException(`Pricing rule must be ${expected}`);
        if ((next === "APPROVED" || next === "ACTIVE") && rule.createdByUserId === userId)
          throw new ConflictException("Maker-checker separation is required");
        if (next === "ACTIVE") {
          const overlap = await database.payPricingRule.findFirst({
            where: {
              operatingContextId: rule.operatingContextId,
              method: rule.method,
              status: "ACTIVE",
              id: { not: rule.id },
              effectiveFrom: { lt: rule.effectiveTo ?? new Date("9999-12-31") },
              OR: [{ effectiveTo: null }, { effectiveTo: { gt: rule.effectiveFrom } }],
            },
          });
          if (overlap !== null)
            throw new ConflictException("An active pricing rule overlaps this validity period");
        }
        const updated = await database.payPricingRule.update({
          where: { id: rule.id },
          data: {
            status: next,
            reason,
            ...(next === "APPROVED" ? { approvedByUserId: userId } : {}),
            ...(next === "ACTIVE" ? { activatedByUserId: userId } : {}),
          },
        });
        await database.payFoundationAudit.create({
          data: {
            organizationId,
            environment,
            actorUserId: userId,
            action: `pay.pricing_rule.${next.toLowerCase()}`,
            targetType: "PayPricingRule",
            targetId: rule.id,
            reason,
            previousValue: { status: rule.status },
            newValue: { status: next, version: rule.version, method: rule.method },
          },
        });
        return updated;
      },
      { isolationLevel: "Serializable" },
    );
  }
}
