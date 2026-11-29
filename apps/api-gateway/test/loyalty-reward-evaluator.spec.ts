import assert from "node:assert/strict";
import test from "node:test";

import { evaluateRewardRule } from "../src/loyalty/loyalty-reward-evaluator.js";

const context = {
  amount: 25_000n,
  channel: "MOBILE",
  countryCode: "ML",
  currency: "XOF",
  isRefunded: false,
  occurredAt: new Date("2026-10-22T12:00:00.000Z"),
  paymentType: "CARD",
};

void test("reward evaluator derives whole points without floating-point money", () => {
  const result = evaluateRewardRule(
    context,
    { countries: ["ML"], currencies: ["XOF"], minimumAmount: "10000" },
    { divisor: "10000", kind: "POINTS_PER_AMOUNT", pointsPerDivisor: "5" },
  );
  assert.deepEqual(result, { eligible: true, reason: null, points: 10n });
});

void test("reward evaluator enforces exclusions and caps before a grant can be created", () => {
  assert.deepEqual(
    evaluateRewardRule(
      { ...context, isRefunded: true },
      { excludeRefunded: true },
      { kind: "FIXED_POINTS", points: "25" },
    ),
    { eligible: false, reason: "refunded", points: 0n },
  );
  assert.deepEqual(evaluateRewardRule(context, {}, { kind: "FIXED_POINTS", points: "25" }, 8n), {
    eligible: true,
    reason: null,
    points: 8n,
  });
});

void test("reward evaluator rejects imprecise or unsafe formulas", () => {
  assert.throws(
    () =>
      evaluateRewardRule(context, { minimumAmount: "1.5" }, { kind: "FIXED_POINTS", points: "1" }),
    /minimumAmount/,
  );
  assert.throws(
    () => evaluateRewardRule(context, {}, { kind: "POINTS_PER_AMOUNT", pointsPerDivisor: "1" }),
    /divisor/,
  );
});
