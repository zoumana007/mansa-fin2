import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";
import { nextSubscriptionPeriodEnd } from "./subscription-billing-policy.js";
import { calculateSubscriptionTax } from "./subscription-tax-policy.js";

/** Prepares idempotent invoice drafts. Charging is owned by a later payment lot. */
@Injectable()
export class SubscriptionBillingService {
  constructor(private readonly prisma: PrismaService) {}

  async prepareDueInvoices(now = new Date()) {
    const due = await this.prisma.subscription.findMany({
      where: {
        status: { in: ["ACTIVE", "TRIALING"] },
        nextBillingAt: { lte: now },
        consentRecord: { status: "GRANTED", withdrawnAt: null },
      },
      include: { planVersion: true, pendingPlanVersion: true },
      take: 500,
    });
    let prepared = 0;
    for (const subscription of due) {
      const created = await this.prisma.$transaction(async (database) => {
        const alreadyPrepared = await database.subscriptionInvoice.findFirst({
          where: {
            subscriptionId: subscription.id,
            periodStart: subscription.currentPeriodEnd,
          },
          select: { id: true },
        });
        if (alreadyPrepared !== null) return false;
        const usePendingPlan =
          subscription.pendingPlanVersion !== null &&
          subscription.pendingPlanChangeAt !== null &&
          subscription.pendingPlanChangeAt <= now;
        const billablePlanVersion = usePendingPlan ? subscription.pendingPlanVersion! : subscription.planVersion;
        const periodEnd = nextSubscriptionPeriodEnd(
          subscription.currentPeriodEnd,
          billablePlanVersion.billingInterval,
          billablePlanVersion.intervalCount,
        );
        const amounts = calculateSubscriptionTax(
          billablePlanVersion.baseAmount,
          billablePlanVersion.taxConfiguration,
        );
        await database.subscriptionInvoice.create({
          data: {
            publicReference: `inv_${randomUUID().replaceAll("-", "")}`,
            subscriptionId: subscription.id,
            currencyCode: subscription.currencyCode,
            subtotalAmount: amounts.subtotalAmount,
            taxAmount: amounts.taxAmount,
            totalAmount: amounts.totalAmount,
            periodStart: subscription.currentPeriodEnd,
            periodEnd,
            dueAt: now,
          },
        });
        await database.subscription.update({
          where: { id: subscription.id },
          data: {
            currentPeriodStart: subscription.currentPeriodEnd,
            currentPeriodEnd: periodEnd,
            nextBillingAt: periodEnd,
            ...(usePendingPlan
              ? { planVersionId: billablePlanVersion.id, pendingPlanVersionId: null, pendingPlanChangeAt: null }
              : {}),
          },
        });
        return true;
      });
      if (created) prepared += 1;
    }
    return prepared;
  }
}
