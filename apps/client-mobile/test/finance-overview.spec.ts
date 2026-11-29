import assert from "node:assert/strict";
import test from "node:test";
import { sumSpendingByCurrency } from "../src/api/finance-overview";

void test("finance totals never mix currencies or round large amounts", () => {
  assert.deepEqual(
    sumSpendingByCurrency([
      { category: "A", currencyCode: "XOF", amount: "9007199254740993" },
      { category: "B", currencyCode: "EUR", amount: "1234" },
      { category: "C", currencyCode: "XOF", amount: "8" },
    ]),
    [
      { currencyCode: "XOF", amount: "9007199254741001" },
      { currencyCode: "EUR", amount: "1234" },
    ],
  );
  assert.throws(
    () => sumSpendingByCurrency([{ category: "A", currencyCode: "XOF", amount: "1.5" }]),
    /Synthèse/,
  );
});
