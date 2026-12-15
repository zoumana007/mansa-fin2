import assert from "node:assert/strict";
import test from "node:test";
import { financeBalanceCurve } from "../src/utils/finance-balance-curve";

const observation = (createdAt: string, accountingBalanceAfter: string, currencyCode = "XOF") => ({
  createdAt,
  accountingBalanceAfter,
  currencyCode,
});

void test("the balance curve requires distinct ledger observations in one currency", () => {
  const first = observation("2026-12-01T10:00:00Z", "100");
  assert.equal(
    financeBalanceCurve([first, observation("2026-12-02T10:00:00Z", "789", "EUR")], "XOF"),
    null,
  );
  assert.equal(
    financeBalanceCurve([first, { ...first, accountingBalanceAfter: "101" }], "XOF"),
    null,
  );
});

void test("the curve sorts historical observations and preserves exact movements at large balances", () => {
  const first = observation("2026-12-01T10:00:00Z", "99999999999999999999999");
  const latest = {
    ...observation("2026-12-03T10:00:00Z", "99999999999999999999999"),
    exactAccountingBalanceAfter: {
      version: 1,
      unit: "MINOR_UNIT",
      numerator: "199999999999999999999999",
      denominator: "2",
    } as const,
  };
  const curve = financeBalanceCurve([latest, first], "XOF");
  assert.equal(curve?.d, "M8,94 C160,94 160,12 312,12");
  assert.equal(curve.first, Date.parse(first.createdAt));
  assert.equal(curve.last, Date.parse(latest.createdAt));
});
