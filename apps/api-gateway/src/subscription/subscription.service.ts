import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";
import { isKycEligible } from "../transfer/transfer-policy.js";
import { nextSubscriptionPeriodEnd } from "./subscription-billing-policy.js";
import { calculateSubscriptionCouponDiscount } from "./subscription-coupon-policy.js";
import {
  calculateSubscriptionProration,
  type SubscriptionProrationMode,
} from "./subscription-proration-policy.js";

/**
 * Read model for the client subscription surface.  Mutation and billing stay
 * deliberately absent until plan governance and payment mandates are wired.
 */
@Injectable()
export class SubscriptionService {
  constructor(private readonly prisma: PrismaService) {}

  listForSubscriber(userId: string) {
    return this.prisma.subscription.findMany({
      where: { subscriberUserId: userId },
      include: {
        planVersion: { include: { plan: { select: { publicReference: true, name: true } } } },
        pendingPlanVersion: {
          include: { plan: { select: { publicReference: true, name: true } } },
        },
        invoices: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { publicReference: true, status: true, totalAmount: true, currencyCode: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getForSubscriber(userId: string, publicReference: string) {
    const subscription = await this.prisma.subscription.findFirst({
      where: { subscriberUserId: userId, publicReference },
      include: {
        planVersion: { include: { plan: { select: { publicReference: true, name: true } } } },
        pendingPlanVersion: {
          include: { plan: { select: { publicReference: true, name: true } } },
        },
        invoices: {
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            publicReference: true,
            status: true,
            subtotalAmount: true,
            discountAmount: true,
            taxAmount: true,
            totalAmount: true,
            currencyCode: true,
            issuedAt: true,
            dueAt: true,
            periodStart: true,
            periodEnd: true,
          },
        },
      },
    });
    if (subscription === null) throw new NotFoundException("Subscription not found");
    return subscription;
  }

  async getInvoiceForSubscriber(userId: string, publicReference: string) {
    const invoice = await this.prisma.subscriptionInvoice.findFirst({
      where: { publicReference, subscription: { subscriberUserId: userId } },
      select: {
        publicReference: true,
        status: true,
        currencyCode: true,
        subtotalAmount: true,
        discountAmount: true,
        taxAmount: true,
        totalAmount: true,
        issuedAt: true,
        dueAt: true,
        periodStart: true,
        periodEnd: true,
        ledgerTransactionId: true,
        subscription: {
          select: {
            publicReference: true,
            planVersion: { include: { plan: { select: { name: true } } } },
          },
        },
      },
    });
    if (invoice === null) throw new NotFoundException("Subscription invoice not found");
    return invoice;
  }

  async quotePlanChange(
    userId: string,
    subscriptionReference: string,
    input: { replacementPlanPublicReference: string; mode: SubscriptionProrationMode },
  ) {
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        publicReference: subscriptionReference,
        subscriberUserId: userId,
        status: { in: ["TRIALING", "ACTIVE", "PAUSED"] },
      },
      include: { planVersion: { include: { plan: true } } },
    });
    if (subscription === null) throw new NotFoundException("Subscription not found");
    const replacementPlan = await this.prisma.subscriptionPlan.findFirst({
      where: {
        publicReference: input.replacementPlanPublicReference,
        status: "ACTIVE",
        countryAvailability: { some: { countryCode: subscription.countryCode, enabled: true } },
      },
    });
    if (replacementPlan === null) throw new NotFoundException("Replacement plan is not available");
    const replacementVersion = await this.prisma.subscriptionPlanVersion.findFirst({
      where: { planId: replacementPlan.id, effectiveAt: { lte: new Date() } },
      orderBy: { effectiveAt: "desc" },
    });
    if (replacementVersion?.currencyCode !== subscription.currencyCode)
      throw new ConflictException("Replacement plan is not compatible with this subscription");
    return {
      subscriptionReference: subscription.publicReference,
      currentPlan: {
        publicReference: subscription.planVersion.plan.publicReference,
        name: subscription.planVersion.plan.name,
      },
      replacementPlan: {
        publicReference: replacementPlan.publicReference,
        name: replacementPlan.name,
      },
      currencyCode: subscription.currencyCode,
      ...calculateSubscriptionProration({
        currentAmount: subscription.planVersion.baseAmount,
        replacementAmount: replacementVersion.baseAmount,
        periodStart: subscription.currentPeriodStart,
        periodEnd: subscription.currentPeriodEnd,
        effectiveAt: new Date(),
        mode: input.mode,
      }),
    };
  }

  /**
   * Records a customer-approved downgrade/upgrade for the end of the current
   * paid period. An immediate change is deliberately refused here: it needs a
   * ledger-backed settlement before the visible plan can change.
   */
  async schedulePlanChange(
    userId: string,
    subscriptionReference: string,
    input: { replacementPlanPublicReference: string; mode: SubscriptionProrationMode },
  ) {
    if (input.mode !== "NEXT_RENEWAL")
      throw new ConflictException("Immediate plan changes require an authorized settlement");

    const subscription = await this.prisma.subscription.findFirst({
      where: {
        publicReference: subscriptionReference,
        subscriberUserId: userId,
        status: { in: ["TRIALING", "ACTIVE", "PAUSED"] },
      },
      include: { planVersion: { include: { plan: true } } },
    });
    if (subscription === null) throw new NotFoundException("Subscription not found");

    const replacementPlan = await this.prisma.subscriptionPlan.findFirst({
      where: {
        publicReference: input.replacementPlanPublicReference,
        status: "ACTIVE",
        countryAvailability: { some: { countryCode: subscription.countryCode, enabled: true } },
      },
    });
    if (replacementPlan === null) throw new NotFoundException("Replacement plan is not available");
    const replacementVersion = await this.prisma.subscriptionPlanVersion.findFirst({
      where: { planId: replacementPlan.id, effectiveAt: { lte: new Date() } },
      orderBy: { effectiveAt: "desc" },
    });
    if (replacementVersion?.currencyCode !== subscription.currencyCode)
      throw new ConflictException("Replacement plan is not compatible with this subscription");
    if (replacementVersion.id === subscription.planVersionId)
      throw new ConflictException("The selected plan is already active");

    const updated = await this.prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        pendingPlanVersionId: replacementVersion.id,
        pendingPlanChangeAt: subscription.currentPeriodEnd,
      },
      include: {
        pendingPlanVersion: {
          include: { plan: { select: { publicReference: true, name: true } } },
        },
      },
    });
    return {
      subscriptionReference: updated.publicReference,
      effectiveAt: updated.pendingPlanChangeAt,
      replacementPlan:
        updated.pendingPlanVersion === null
          ? null
          : {
              publicReference: updated.pendingPlanVersion.plan.publicReference,
              name: updated.pendingPlanVersion.plan.name,
            },
    };
  }

  /** Pausing preserves all financial records and stops future collection scheduling. */
  async pause(userId: string, subscriptionReference: string) {
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        publicReference: subscriptionReference,
        subscriberUserId: userId,
        status: { in: ["TRIALING", "ACTIVE"] },
      },
      select: { id: true, publicReference: true },
    });
    if (subscription === null) throw new NotFoundException("Subscription not found");
    return this.prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "PAUSED", nextBillingAt: null, nextCollectionAttemptAt: null },
    });
  }

  /** A paused entitlement may resume only within its already-paid period. */
  async resume(userId: string, subscriptionReference: string, now = new Date()) {
    const subscription = await this.prisma.subscription.findFirst({
      where: { publicReference: subscriptionReference, subscriberUserId: userId, status: "PAUSED" },
      select: { id: true, currentPeriodEnd: true, planVersion: { select: { baseAmount: true } } },
    });
    if (subscription === null) throw new NotFoundException("Subscription not found");
    if (subscription.currentPeriodEnd <= now)
      throw new ConflictException("A paused subscription cannot resume after its paid period");
    return this.prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: "ACTIVE",
        nextBillingAt:
          subscription.planVersion.baseAmount === 0n ? null : subscription.currentPeriodEnd,
      },
    });
  }

  /**
   * Universal safe cancellation mode: customer service remains available until
   * the explicit period end. Immediate cancellation/refund remains governed by
   * country-approved policy and a later Ledger-backed refund flow.
   */
  async cancelAtPeriodEnd(userId: string, subscriptionReference: string) {
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        publicReference: subscriptionReference,
        subscriberUserId: userId,
        status: { in: ["TRIALING", "ACTIVE", "PAUSED", "PAST_DUE", "GRACE_PERIOD"] },
      },
      select: { id: true, currentPeriodEnd: true },
    });
    if (subscription === null) throw new NotFoundException("Subscription not found");
    return this.prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: "CANCEL_AT_PERIOD_END",
        cancelAt: subscription.currentPeriodEnd,
        nextBillingAt: null,
        nextCollectionAttemptAt: null,
      },
    });
  }

  async subscribe(
    userId: string,
    input: {
      planPublicReference: string;
      countryCode: string;
      environment: string;
      locale: string;
      paymentMethodType?: "WALLET";
      paymentMethodReference?: string;
      couponCode?: string;
    },
  ) {
    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: {
        publicReference: input.planPublicReference,
        status: "ACTIVE",
        countryAvailability: { some: { countryCode: input.countryCode, enabled: true } },
      },
    });
    if (plan === null) throw new NotFoundException("Subscription plan is not available");
    const version = await this.prisma.subscriptionPlanVersion.findFirst({
      where: { planId: plan.id, effectiveAt: { lte: new Date() } },
      orderBy: { effectiveAt: "desc" },
    });
    if (version === null) throw new ConflictException("Subscription plan has no effective version");
    const couponCode = input.couponCode?.trim().toUpperCase();
    const coupon =
      couponCode === undefined || couponCode.length === 0
        ? null
        : await this.prisma.subscriptionCoupon.findFirst({
            where: {
              ownerType: plan.ownerType,
              ownerReference: plan.ownerReference,
              code: couponCode,
              status: "ACTIVE",
              AND: [
                { OR: [{ validFrom: null }, { validFrom: { lte: new Date() } }] },
                { OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }] },
                { OR: [{ currencyCode: null }, { currencyCode: version.currencyCode }] },
                { OR: [{ minimumAmount: null }, { minimumAmount: { lte: version.baseAmount } }] },
                {
                  OR: [
                    { eligiblePlans: { none: {} } },
                    { eligiblePlans: { some: { planId: plan.id } } },
                  ],
                },
              ],
            },
          });
    if (couponCode !== undefined && couponCode.length > 0 && coupon === null)
      throw new ConflictException("Subscription coupon is not eligible");
    if (coupon !== null) calculateSubscriptionCouponDiscount(version.baseAmount, coupon);
    const isFree = version.baseAmount === 0n;
    if (!isFree) {
      const kyc = await this.prisma.kycProfile.findUnique({
        where: { userId },
        select: { status: true, expiresAt: true },
      });
      if (!isKycEligible(kyc?.status, kyc?.expiresAt))
        throw new ConflictException(
          "An approved, valid KYC profile is required for this subscription",
        );
    }
    if (
      !isFree &&
      (input.paymentMethodType !== "WALLET" || input.paymentMethodReference === undefined)
    )
      throw new ConflictException("An eligible Mansa Wallet is required for this subscription");
    if (input.paymentMethodType === "WALLET") {
      const walletId = input.paymentMethodReference;
      if (walletId === undefined)
        throw new ConflictException("Subscription wallet reference is required");
      const wallet = await this.prisma.wallet.findFirst({
        where: {
          id: walletId,
          ownerUserId: userId,
          status: { in: ["ACTIVE", "LIMITED"] },
          currencyCode: version.currencyCode,
          countryCode: input.countryCode,
          environment: input.environment,
        },
        select: { id: true },
      });
      if (wallet === null) throw new ConflictException("Subscription wallet is not eligible");
    }
    const existing = await this.prisma.subscription.findFirst({
      where: {
        subscriberUserId: userId,
        planVersion: { planId: plan.id },
        status: {
          in: ["TRIALING", "ACTIVE", "PAST_DUE", "GRACE_PERIOD", "PAUSED", "CANCEL_AT_PERIOD_END"],
        },
      },
      select: { publicReference: true },
    });
    if (existing !== null)
      throw new ConflictException("An active subscription already exists for this plan");
    const now = new Date();
    const periodEnd = nextSubscriptionPeriodEnd(
      now,
      version.billingInterval,
      version.intervalCount,
    );
    const purpose = `subscription-renewal:${randomUUID()}`;
    return this.prisma.$transaction(async (database) => {
      const consent = await database.consentRecord.create({
        data: {
          subjectId: userId,
          countryCode: input.countryCode,
          purpose,
          policyVersion: version.termsVersion,
          channel: "CLIENT_MOBILE",
          locale: input.locale,
          proofReference: `subscription:${plan.publicReference}:${String(version.versionNumber)}`,
        },
      });
      if (coupon?.firstSubscriptionOnly) {
        const previousSubscriptions = await database.subscription.count({
          where: { subscriberUserId: userId },
        });
        if (previousSubscriptions > 0)
          throw new ConflictException("Coupon applies to a first subscription only");
      }
      if (coupon !== null) {
        const claimed = await database.subscriptionCoupon.updateMany({
          where: {
            id: coupon.id,
            status: "ACTIVE",
            ...(coupon.maximumRedemptions === null
              ? {}
              : { consumedRedemptions: { lt: coupon.maximumRedemptions } }),
          },
          data: { consumedRedemptions: { increment: 1 } },
        });
        if (claimed.count !== 1)
          throw new ConflictException("Subscription coupon usage limit reached");
      }
      const subscription = await database.subscription.create({
        data: {
          publicReference: `sub_${randomUUID().replaceAll("-", "")}`,
          subscriberUserId: userId,
          planVersionId: version.id,
          consentRecordId: consent.id,
          currencyCode: version.currencyCode,
          ...(input.paymentMethodType === undefined
            ? {}
            : {
                paymentMethodType: input.paymentMethodType,
                paymentMethodReference: input.paymentMethodReference,
              }),
          status: version.trialDays > 0 ? "TRIALING" : "ACTIVE",
          startedAt: now,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          nextBillingAt: isFree ? null : periodEnd,
          countryCode: input.countryCode,
          environment: input.environment,
        },
      });
      if (coupon !== null) {
        await database.subscriptionCouponRedemption.create({
          data: { couponId: coupon.id, subscriptionId: subscription.id, subscriberUserId: userId },
        });
      }
      return subscription;
    });
  }
}
