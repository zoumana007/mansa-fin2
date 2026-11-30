import assert from "node:assert/strict";
import test from "node:test";

import {
  collectionRecoveryDates,
  parseSubscriptionCollectionPolicy,
} from "../src/subscription/subscription-collection-policy.js";

void test("default collection policy follows the documented retry cadence", () => {
  const policy = parseSubscriptionCollectionPolicy(null);
  assert.deepEqual(policy.retryDelaysHours, [24, 72, 168]);
  const dates = collectionRecoveryDates(new Date("2026-01-01T00:00:00Z"), 1, policy);
  assert.equal(dates.nextRetryAt?.toISOString(), "2026-01-02T00:00:00.000Z");
});

void test("collection policy rejects unbounded retry schedules", () => {
  assert.throws(() =>
    parseSubscriptionCollectionPolicy({ retryDelaysHours: [0], gracePeriodHours: 1 }),
  );
});
