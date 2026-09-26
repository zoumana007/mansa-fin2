import { Injectable } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";

/** Applies only already-approved lifecycle transitions; it never deletes data. */
@Injectable()
export class SubscriptionLifecycleService {
  constructor(private readonly prisma: PrismaService) {}

  async finalizeDueCancellations(now = new Date()) {
    const result = await this.prisma.subscription.updateMany({
      where: { status: "CANCEL_AT_PERIOD_END", cancelAt: { lte: now } },
      data: { status: "CANCELLED", nextBillingAt: null, nextCollectionAttemptAt: null },
    });
    return result.count;
  }
}
