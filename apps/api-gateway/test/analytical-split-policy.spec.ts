import assert from "node:assert/strict";
import test from "node:test";
import { validateAnalyticalSplit } from "../src/transaction-category/analytical-split-policy.js";

void test("analytical allocation covers the exact debit without losing monetary precision", () => {
  const result = validateAnalyticalSplit(9007199254740993n, "XOF", "XOF", [
    { category: " Maison ", amount: "9007199254740992" },
    { category: "Loisirs", amount: "1" },
  ]);
  assert.deepEqual(result, [
    { category: "Maison", amount: 9007199254740992n },
    { category: "Loisirs", amount: 1n },
  ]);
});

void test("analytical allocation rejects both incomplete and excessive allocations", () => {
  for (const amount of ["99", "101"])
    assert.throws(
      () => validateAnalyticalSplit(100n, "XOF", "XOF", [{ category: "Maison", amount }]),
      /exactement/,
    );
});

void test("analytical allocation rejects invalid currencies, categories and monetary inputs", () => {
  assert.throws(
    () => validateAnalyticalSplit(100n, "XOF", "EUR", [{ category: "Maison", amount: "100" }]),
    /devise/,
  );
  assert.throws(
    () =>
      validateAnalyticalSplit(100n, "XOF", "XOF", [
        { category: "Maison", amount: "50" },
        { category: " MAISON ", amount: "50" },
      ]),
    /unique/,
  );
  for (const amount of ["0", "-1", "1.5", "1e2", "", "01"])
    assert.throws(
      () => validateAnalyticalSplit(100n, "XOF", "XOF", [{ category: "Maison", amount }]),
      /entier/,
    );
  assert.throws(() => validateAnalyticalSplit(100n, "XOF", "XOF", []));
});
