import assert from "node:assert/strict";
import test from "node:test";

import {
  aggregateSubscriptionUsage,
  calculateTieredUsageCharge,
} from "../src/subscription/subscription-usage-policy.js";

void test("usage aggregation is deterministic for last value and average", () => {
  const events = [
    { quantity: 4n, occurredAt: new Date("2026-01-01T00:00:00Z"), sourceReference: "b" },
    { quantity: 8n, occurredAt: new Date("2026-01-01T00:00:00Z"), sourceReference: "c" },
  ];
  assert.equal(aggregateSubscriptionUsage("LAST_VALUE", events), 8n);
  assert.equal(aggregateSubscriptionUsage("AVERAGE", events), 6n);
});

void test("graduated usage pricing respects included units and tiers", () => {
  assert.deepEqual(
    calculateTieredUsageCharge({
      quantity: 16n,
      includedUnits: 5n,
      pricing: "GRADUATED",
      tiers: [
        { upTo: 10n, unitAmount: 3n },
        { upTo: null, unitAmount: 2n },
      ],
    }),
    { billableUnits: 11n, amount: 32n },
  );
});

void test("usage price can be capped by contract", () => {
  assert.deepEqual(
    calculateTieredUsageCharge({
      quantity: 100n,
      includedUnits: 0n,
      pricing: "VOLUME",
      maximumBillableAmount: 50n,
      tiers: [{ upTo: null, unitAmount: 1n }],
    }),
    { billableUnits: 100n, amount: 50n },
  );
});
