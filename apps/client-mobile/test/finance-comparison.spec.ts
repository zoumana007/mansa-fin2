import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { comparisonWidths, financeComparison } from "../src/utils/finance-comparison";

const row = {
  currencyCode: "XOF",
  currentAmount: "90071992547409930",
  previousAmount: "45035996273704965",
  differenceAmount: "45035996273704965",
  averageDailyAmount: "3002399751580331",
};

void test("Finance comparisons preserve exact money and compute widths without a money-to-float conversion", () => {
  assert.deepEqual(financeComparison([row]), [row]);
  assert.deepEqual(comparisonWidths(row.currentAmount, row.previousAmount), [100, 50]);
  assert.deepEqual(comparisonWidths("0", "0"), [0, 0]);
  assert.deepEqual(comparisonWidths("0", row.previousAmount), [0, 100]);
  assert.deepEqual(financeComparison([]), []);
});

void test("the Finance map does not reuse the personal spending map or call any market provider", async () => {
  const map = await readFile(
    new URL("../src/components/FinanceWorldMap.tsx", import.meta.url),
    "utf8",
  );
  const finance = await readFile(
    new URL("../src/screens/FinanceScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(finance, /<FinanceWorldMap\s*\/>/u);
  assert.match(map, /world-countries/u);
  assert.match(map, /Rechercher un pays/u);
  assert.match(map, /Aucune cotation vérifiée/u);
  assert.doesNotMatch(map, /\b(?:fetch|HomeAnalysisScreen|Location)\b/u);
});

void test("inconsistent, duplicate and malformed period totals cannot masquerade as zero", () => {
  for (const invalid of [
    [row, row],
    [{ ...row, currentAmount: "0" }],
    [{ ...row, previousAmount: "-1" }],
  ])
    assert.throws(() => financeComparison(invalid), /Comparaison/u);
});
