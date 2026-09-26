import assert from "node:assert/strict";
import test from "node:test";

import { calculateSubscriptionProration } from "../src/subscription/subscription-proration-policy.js";

void test("an immediate upgrade charges only the unused-period difference", () => {
  const quote = calculateSubscriptionProration({
    currentAmount: 1_000n,
    replacementAmount: 3_000n,
    periodStart: new Date("2026-01-01T00:00:00.000Z"),
    periodEnd: new Date("2026-01-11T00:00:00.000Z"),
    effectiveAt: new Date("2026-01-06T00:00:00.000Z"),
    mode: "IMMEDIATE",
  });
  assert.deepEqual(quote, {
    chargeAmount: 1_000n,
    creditAmount: 0n,
    effectiveAt: new Date("2026-01-06T00:00:00.000Z"),
  });
});

void test("a deferred downgrade does not fabricate an immediate credit", () => {
  const quote = calculateSubscriptionProration({
    currentAmount: 3_000n,
    replacementAmount: 1_000n,
    periodStart: new Date("2026-01-01T00:00:00.000Z"),
    periodEnd: new Date("2026-01-11T00:00:00.000Z"),
    effectiveAt: new Date("2026-01-06T00:00:00.000Z"),
    mode: "NEXT_RENEWAL",
  });
  assert.equal(quote.creditAmount, 0n);
  assert.equal(quote.effectiveAt.toISOString(), "2026-01-11T00:00:00.000Z");
});
