import assert from "node:assert/strict";
import test from "node:test";

import { canStartCashDailyUsage, isCashAmountWithinLimit } from "../src/agent/cash-limit-policy.js";

const rule = { minimumAmount: 1_000n, maximumAmount: 100_000n };

void test("cash amount limits include both configured boundaries", () => {
  assert.equal(isCashAmountWithinLimit(1_000n, rule), true);
  assert.equal(isCashAmountWithinLimit(100_000n, rule), true);
});

void test("cash daily usage rejects an operation larger than the full daily capacity", () => {
  assert.equal(canStartCashDailyUsage(50_000n, { ...rule, dailyAmountLimit: 49_999n }), false);
  assert.equal(canStartCashDailyUsage(50_000n, { ...rule, dailyAmountLimit: 50_000n }), true);
});

void test("cash amount limits reject values outside configured boundaries", () => {
  assert.equal(isCashAmountWithinLimit(999n, rule), false);
  assert.equal(isCashAmountWithinLimit(100_001n, rule), false);
});
