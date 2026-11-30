import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateSubscriptionCouponDiscount,
  couponCanApplyForCycle,
} from "../src/subscription/subscription-coupon-policy.js";

void test("subscription coupon caps a fixed discount at the invoice subtotal", () => {
  assert.deepEqual(
    calculateSubscriptionCouponDiscount(500n, {
      discountType: "FIXED_AMOUNT",
      discountValue: 800n,
    }),
    { appliedDiscount: 500n, discountedAmount: 0n },
  );
});

void test("subscription coupon calculates a percentage in basis points", () => {
  assert.deepEqual(
    calculateSubscriptionCouponDiscount(10_000n, {
      discountType: "PERCENTAGE",
      discountValue: 2_500n,
    }),
    { appliedDiscount: 2_500n, discountedAmount: 7_500n },
  );
});

void test("repeating coupons stop at their approved cycle count", () => {
  assert.equal(
    couponCanApplyForCycle({
      duration: "REPEATING",
      durationCycles: 2,
      appliedCycles: 2,
      validFrom: null,
      validUntil: null,
      now: new Date("2026-01-01T00:00:00Z"),
    }),
    false,
  );
});
