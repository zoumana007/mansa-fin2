import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { parseClientBudgetUsage } from "../src/api/budgets-contract";
import { formatWalletAmount } from "../src/api/wallet-exact";
import { budgetUsedPercent } from "../src/utils/budget-usage";
const exact = (numerator: string, denominator: string) => ({
  version: 1,
  unit: "MINOR_UNIT",
  numerator,
  denominator,
});
const usage = {
  budgetId: "budget",
  limitAmount: "1",
  spentAmount: "0",
  remainingAmount: "0",
  exceeded: false,
  precisionVersion: 2,
  exactSpentAmount: exact("1", "2"),
  exactRemainingAmount: exact("1", "2"),
};
void test("fractional budget usage reconciles exact fields rather than whole compatibility projections", () => {
  const parsed = parseClientBudgetUsage([usage])[0];
  assert.ok(parsed);
  assert.equal(budgetUsedPercent(parsed), 50);
  assert.match(formatWalletAmount(parsed.spentAmount, "XOF", parsed.exactSpentAmount), /0[,.]5/);
  assert.match(
    formatWalletAmount(parsed.remainingAmount, "XOF", parsed.exactRemainingAmount),
    /0[,.]5/,
  );
  const over = parseClientBudgetUsage([
    {
      ...usage,
      spentAmount: "1",
      exceeded: true,
      exactSpentAmount: exact("10001", "10000"),
      exactRemainingAmount: exact("0", "1"),
    },
  ])[0];
  assert.ok(over);
  assert.equal(over.exceeded, true);
  assert.equal(budgetUsedPercent(over), 100);
});
void test("incomplete, altered, noncanonical or unreconciled precision cannot render misleading amounts", () => {
  for (const change of [
    { precisionVersion: 3 },
    { exactSpentAmount: undefined },
    { exactRemainingAmount: undefined },
    { spentAmount: "1" },
    { exceeded: true },
    { exactSpentAmount: exact("2", "4") },
    { exactRemainingAmount: exact("1", "4") },
  ])
    assert.throws(() => parseClientBudgetUsage([{ ...usage, ...change }]));
});
void test("large exact amounts and whole-only legacy usage remain readable without monetary Number conversion", () => {
  const huge = parseClientBudgetUsage([
    {
      ...usage,
      limitAmount: "9007199254740994",
      spentAmount: "9007199254740993",
      exactSpentAmount: exact("90071992547409930001", "10000"),
      exactRemainingAmount: exact("9999", "10000"),
    },
  ])[0];
  assert.ok(huge);
  assert.match(
    formatWalletAmount(huge.spentAmount, "XOF", huge.exactSpentAmount).replace(/\s/g, ""),
    /9007199254740993[,.]0001/,
  );
  assert.equal(budgetUsedPercent(huge), 99.99);
  const legacy = parseClientBudgetUsage([
    { budgetId: "old", limitAmount: "4", spentAmount: "1", remainingAmount: "3", exceeded: false },
  ])[0];
  assert.equal(budgetUsedPercent(legacy), 25);
});
void test("the budget screen formats both spending and remainder with the exact monetary formatter", async () => {
  const source = await readFile(
    new URL("../src/screens/BudgetsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(
    source.includes("usage.exactSpentAmount") &&
      source.includes("usage.exactRemainingAmount") &&
      source.includes("budgetUsedPercent(usage)"),
  );
});
