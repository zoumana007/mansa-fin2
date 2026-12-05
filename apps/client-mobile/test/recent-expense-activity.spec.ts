import assert from "node:assert/strict";
import test from "node:test";
import type { ExpenseActivityRow } from "../src/api/expense-activity";
import type { WalletHistoryEntry } from "../src/api/wallet";
import { mergeRecentExpenseActivity } from "../src/utils/recent-expense-activity";

const ledger = {
  id: "ledger-entry",
  transaction: { id: "transaction", effectiveAt: "2026-12-03T11:00:00Z" },
} as WalletHistoryEntry;
const declined: ExpenseActivityRow = {
  id: "declined",
  shareReference: `exp_${"1".repeat(32)}`,
  perspective: "RECEIVED",
  status: "DECLINED",
  amount: "500",
  currencyCode: "XOF",
  updatedAt: "2026-12-04T11:00:00Z",
  expiresAt: null,
};
const paid: ExpenseActivityRow = {
  ...declined,
  id: "paid",
  status: "PAID",
  ledgerTransactionId: ledger.transaction.id,
};
const filters = { oldest: false, query: "", periodDays: null, amountsVisible: false };

void test("recent shares interleave with ledger operations without duplicating a settled amount", () => {
  const result = mergeRecentExpenseActivity([ledger], [declined, paid], filters);
  assert.deepEqual(
    result.months.flatMap((month) => month.rows.map((row) => row.value.id)),
    ["declined", "ledger-entry"],
  );
  assert.equal(result.byLedger.get(ledger.transaction.id), paid);
  const oldest = mergeRecentExpenseActivity([ledger], [declined], { ...filters, oldest: true });
  assert.deepEqual(
    oldest.months[0]?.rows.map((row) => row.kind),
    ["ledger", "expense"],
  );
});

void test("activity search matches the refusal and never searches a masked amount", () => {
  assert.equal(
    mergeRecentExpenseActivity([], [declined], { ...filters, query: "refusée" }).months.length,
    1,
  );
  assert.equal(
    mergeRecentExpenseActivity([], [declined], { ...filters, query: "500" }).months.length,
    0,
  );
  assert.equal(
    mergeRecentExpenseActivity([], [declined], { ...filters, query: "500", amountsVisible: true })
      .months.length,
    1,
  );
  assert.equal(
    mergeRecentExpenseActivity(
      [],
      [declined],
      { ...filters, periodDays: 1 },
      Date.parse("2026-12-06T00:00:00Z"),
    ).months.length,
    0,
  );
});
