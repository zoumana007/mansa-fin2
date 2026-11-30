import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";
import {
  collectionRecoveryDates,
  parseSubscriptionCollectionPolicy,
} from "./subscription-collection-policy.js";

/**
 * Records a confirmed provider failure. This is deliberately not an HTTP
 * payment endpoint: a later connector must first verify the provider event.
 */
@Injectable()
export class SubscriptionCollectionRecoveryService {
  constructor(private readonly prisma: PrismaService) {}

  async recordFailure(input: {
    invoicePublicReference: string;
    idempotencyKey: string;
    failureCategory:
      | "INSUFFICIENT_FUNDS"
      | "EXPIRED_OR_INVALID_MANDATE"
      | "PROVIDER_UNAVAILABLE"
      | "TIMEOUT"
      | "DECLINED"
      | "SUSPECTED_FRAUD"
      | "UNKNOWN";
    providerReference?: string;
    failedAt?: Date;
  }) {
    const failedAt = input.failedAt ?? new Date();
    return this.prisma.$transaction(async (database) => {
      const invoice = await database.subscriptionInvoice.findUnique({
        where: { publicReference: input.invoicePublicReference },
        include: { subscription: { include: { planVersion: true } } },
      });
      if (invoice === null) throw new NotFoundException("Subscription invoice not found");
      const existing = await database.subscriptionPaymentAttempt.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing !== null) return existing;

      const attemptNumber =
        (await database.subscriptionPaymentAttempt.count({
          where: { invoiceId: invoice.id },
        })) + 1;
      const attempt = await database.subscriptionPaymentAttempt.create({
        data: {
          publicReference: `subpa_${randomUUID().replaceAll("-", "")}`,
          subscriptionId: invoice.subscriptionId,
          invoiceId: invoice.id,
          idempotencyKey: input.idempotencyKey,
          attemptNumber,
          status: "FAILED",
          failureCategory: input.failureCategory,
          ...(input.providerReference === undefined
            ? {}
            : { providerReference: input.providerReference }),
          scheduledAt: failedAt,
          completedAt: failedAt,
        },
      });
      const policy = parseSubscriptionCollectionPolicy(
        invoice.subscription.planVersion.collectionPolicy,
      );
      const dates = collectionRecoveryDates(failedAt, attemptNumber, policy);
      await database.subscriptionInvoice.update({
        where: { id: invoice.id },
        data: { status: "OVERDUE" },
      });
      await database.subscription.update({
        where: { id: invoice.subscriptionId },
        data: {
          status: policy.gracePeriodHours > 0 ? "GRACE_PERIOD" : "PAST_DUE",
          paymentFailureCount: { increment: 1 },
          lastPaymentFailureAt: failedAt,
          gracePeriodEndsAt: dates.gracePeriodEndsAt,
          nextCollectionAttemptAt: dates.nextRetryAt,
        },
      });
      return attempt;
    });
  }
}
