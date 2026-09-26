import assert from "node:assert/strict";
import test from "node:test";

import { nextSubscriptionPeriodEnd } from "../src/subscription/subscription-billing-policy.js";

void test("subscription monthly periods remain deterministic across a short month", () => {
  assert.equal(
    nextSubscriptionPeriodEnd(new Date("2026-01-31T12:00:00.000Z"), "MONTH", 1).toISOString(),
    "2026-02-28T12:00:00.000Z",
  );
});

void test("custom calendar periods cannot be guessed", () => {
  assert.throws(
    () => nextSubscriptionPeriodEnd(new Date(), "CUSTOM_CALENDAR", 1),
    /published billing schedule/i,
  );
});
