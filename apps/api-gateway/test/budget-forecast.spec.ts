import assert from "node:assert/strict";
import test from "node:test";
import { calculateBudgetForecast } from "../src/budget/budget-forecast.js";

const at = (value: string) => new Date(value);

void test("budget forecast stays a reduced exact estimate during its period", () => {
  const result = calculateBudgetForecast({
    periodStart: at("2026-01-01T00:00:00.000Z"),
    periodEnd: at("2026-01-10T23:59:59.999Z"),
    calculatedAt: at("2026-01-05T23:59:59.999Z"),
    spentAtoms: 15n,
    limitAtoms: 100n,
  });
  assert.deepEqual(result, {
    state: "ACTIVE",
    elapsedMilliseconds: "432000000",
    totalMilliseconds: "864000000",
    projectedSpentAtoms: { numerator: "30", denominator: "1" },
    projectedDifferenceAtoms: { numerator: "70", denominator: "1" },
  });
});

void test("budget forecast neither predicts before a period nor changes a completed fact", () => {
  const common = {
    periodStart: at("2026-01-02T00:00:00.000Z"),
    periodEnd: at("2026-01-02T00:00:00.999Z"),
    spentAtoms: 7n,
    limitAtoms: 10n,
  };
  assert.equal(
    calculateBudgetForecast({ ...common, calculatedAt: at("2026-01-01T23:59:59.999Z") })
      .projectedSpentAtoms,
    null,
  );
  assert.deepEqual(
    calculateBudgetForecast({ ...common, calculatedAt: at("2026-01-03T00:00:00.000Z") })
      .projectedDifferenceAtoms,
    { numerator: "3", denominator: "1" },
  );
});
