/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { calculateProjectPlan } from "../src/project/project-calculator.js";

const now = new Date("2026-09-14T12:00:00.000Z");

test("project calculator returns only indicative savings scenarios", () => {
  const plan = calculateProjectPlan(
    {
      targetAmount: 120_000n,
      currentAmount: 20_000n,
      targetDate: new Date("2026-12-14T12:00:00.000Z"),
    },
    now,
  );

  assert.equal(plan.remaining, "100000");
  assert.equal(plan.monthlyAmount, "33334");
  assert.equal(plan.weeklyAmount, "7693");
  assert.equal(plan.progressPercent, 16.66);
  assert.equal(plan.scenarios.acceleratedMonthlyAmount, "50000");
  assert.equal(plan.estimatedDurationDays, 91);
});

test("project calculator rejects a past date and invalid amounts", () => {
  assert.throws(
    () => calculateProjectPlan({ targetAmount: 1n, currentAmount: 0n, targetDate: now }, now),
    /Invalid project plan/,
  );
  assert.throws(
    () =>
      calculateProjectPlan(
        { targetAmount: 0n, currentAmount: 0n, targetDate: new Date("2026-09-15") },
        now,
      ),
    /Invalid project plan/,
  );
});

test("project calculator caps progress when the target is already funded", () => {
  const plan = calculateProjectPlan(
    { targetAmount: 1n, currentAmount: 2n, targetDate: new Date("2026-09-15T12:00:00.000Z") },
    now,
  );
  assert.equal(plan.progressPercent, 100);
  assert.equal(plan.remaining, "0");
});
