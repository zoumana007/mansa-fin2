import assert from "node:assert/strict";
import test from "node:test";
import { compareBudgetPeriods } from "../src/budget/budget-comparison.js";

void test("budget comparisons retain exact atoms and do not divide by zero", () => {
  assert.deepEqual(compareBudgetPeriods(15001n, 10000n), {
    currentAtoms: "15001",
    previousAtoms: "10000",
    differenceAtoms: "5001",
    percentageChange: { numerator: "500100", denominator: "10000" },
  });
  assert.equal(compareBudgetPeriods(1n, 0n).percentageChange, null);
  assert.throws(() => compareBudgetPeriods(-1n, 0n));
});
