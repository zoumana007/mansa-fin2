import { Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import { aggregateSubscriptionUsage } from "./subscription-usage-policy.js";

/** Internal ingestion boundary for trusted product/provider events, never client supplied counters. */
@Injectable()
export class SubscriptionUsageService {
  constructor(private readonly prisma: PrismaService) {}

  async recordUsage(input: {
    subscriptionPublicReference: string;
    metricCode: string;
    sourceReference: string;
    quantity: bigint;
    occurredAt: Date;
    metadata?: object;
  }) {
    if (input.quantity < 0n) throw new Error("Usage quantity cannot be negative");
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        publicReference: input.subscriptionPublicReference,
        status: { in: ["TRIALING", "ACTIVE", "GRACE_PERIOD"] },
      },
      select: {
        id: true,
        planVersion: {
          select: {
            usageMetrics: { where: { internalCode: input.metricCode }, select: { id: true } },
          },
        },
      },
    });
    const metric = subscription?.planVersion.usageMetrics[0];
    if (subscription === null || metric === undefined)
      throw new NotFoundException("Subscription usage metric not found");
    return this.prisma.subscriptionUsageEvent.upsert({
      where: {
        subscriptionId_metricId_sourceReference: {
          subscriptionId: subscription.id,
          metricId: metric.id,
          sourceReference: input.sourceReference,
        },
      },
      create: {
        subscriptionId: subscription.id,
        metricId: metric.id,
        sourceReference: input.sourceReference,
        quantity: input.quantity,
        occurredAt: input.occurredAt,
        ...(input.metadata === undefined ? {} : { metadata: input.metadata }),
      },
      update: {},
    });
  }

  async aggregateCurrentPeriod(subscriptionId: string, metricId: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { id: subscriptionId },
      select: { currentPeriodStart: true, currentPeriodEnd: true },
    });
    if (subscription === null) throw new NotFoundException("Subscription not found");
    const metric = await this.prisma.subscriptionUsageMetric.findUnique({
      where: { id: metricId },
      select: { aggregation: true },
    });
    if (metric === null) throw new NotFoundException("Subscription usage metric not found");
    const events = await this.prisma.subscriptionUsageEvent.findMany({
      where: {
        subscriptionId,
        metricId,
        occurredAt: { gte: subscription.currentPeriodStart, lt: subscription.currentPeriodEnd },
      },
      select: { quantity: true, occurredAt: true, sourceReference: true },
    });
    return aggregateSubscriptionUsage(metric.aggregation, events);
  }
}
