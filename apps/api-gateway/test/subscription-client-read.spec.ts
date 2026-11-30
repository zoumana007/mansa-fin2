import assert from "node:assert/strict";
import test from "node:test";

import { ConflictException, NotFoundException } from "@nestjs/common";
import { SubscriptionService } from "../src/subscription/subscription.service.js";

void test("subscription details are scoped to their subscriber", async () => {
  const service = new SubscriptionService({
    subscription: { findFirst: () => Promise.resolve(null) },
  } as never);

  await assert.rejects(
    service.getForSubscriber("user-a", "sub_private"),
    (error: unknown) => error instanceof NotFoundException,
  );
});

void test("a client cannot subscribe to a plan unavailable in its country", async () => {
  const service = new SubscriptionService({
    subscriptionPlan: { findFirst: () => Promise.resolve(null) },
  } as never);

  await assert.rejects(
    service.subscribe("user-a", {
      planPublicReference: "spl_private",
      countryCode: "ML",
      environment: "test",
      locale: "fr-FR",
    }),
    (error: unknown) => error instanceof NotFoundException,
  );
});

void test("a paid subscription requires approved and current KYC", async () => {
  const service = new SubscriptionService({
    subscriptionPlan: {
      findFirst: () => Promise.resolve({ id: "plan", ownerType: "MANSA", ownerReference: "mansa" }),
    },
    subscriptionPlanVersion: {
      findFirst: () => Promise.resolve({ baseAmount: 1n, currencyCode: "XOF" }),
    },
    kycProfile: { findUnique: () => Promise.resolve({ status: "EXPIRED", expiresAt: null }) },
  } as never);
  await assert.rejects(
    service.subscribe("user-a", {
      planPublicReference: "spl_paid",
      countryCode: "ML",
      environment: "test",
      locale: "fr-FR",
    }),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("subscription invoice details remain scoped to their subscriber", async () => {
  const service = new SubscriptionService({
    subscriptionInvoice: { findFirst: () => Promise.resolve(null) },
  } as never);
  await assert.rejects(
    service.getInvoiceForSubscriber("user-a", "inv_private"),
    (error: unknown) => error instanceof NotFoundException,
  );
});

void test("a plan-change quote is unavailable outside the subscriber scope", async () => {
  const service = new SubscriptionService({
    subscription: { findFirst: () => Promise.resolve(null) },
  } as never);
  await assert.rejects(
    service.quotePlanChange("user-a", "sub_private", {
      replacementPlanPublicReference: "spl_other",
      mode: "IMMEDIATE",
    }),
    (error: unknown) => error instanceof NotFoundException,
  );
});

void test("an immediate plan change is refused until a ledger settlement exists", async () => {
  const service = new SubscriptionService({} as never);
  await assert.rejects(
    service.schedulePlanChange("user-a", "sub_private", {
      replacementPlanPublicReference: "spl_other",
      mode: "IMMEDIATE",
    }),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("a deferred plan change remains scoped to its subscriber", async () => {
  const service = new SubscriptionService({
    subscription: { findFirst: () => Promise.resolve(null) },
  } as never);
  await assert.rejects(
    service.schedulePlanChange("user-a", "sub_private", {
      replacementPlanPublicReference: "spl_other",
      mode: "NEXT_RENEWAL",
    }),
    (error: unknown) => error instanceof NotFoundException,
  );
});

void test("subscription lifecycle actions remain scoped to their subscriber", async () => {
  const service = new SubscriptionService({
    subscription: { findFirst: () => Promise.resolve(null) },
  } as never);
  await assert.rejects(
    service.pause("user-a", "sub_private"),
    (error: unknown) => error instanceof NotFoundException,
  );
  await assert.rejects(
    service.resume("user-a", "sub_private"),
    (error: unknown) => error instanceof NotFoundException,
  );
  await assert.rejects(
    service.cancelAtPeriodEnd("user-a", "sub_private"),
    (error: unknown) => error instanceof NotFoundException,
  );
});
