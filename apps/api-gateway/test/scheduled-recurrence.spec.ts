import assert from "node:assert/strict";
import test from "node:test";
import { nextScheduledOccurrence } from "../src/transfer/scheduled-recurrence.js";

const monthly = {
  frequency: "MONTHLY",
  intervalDays: null,
  endsAt: null,
  maxOccurrences: null,
  completedOccurrences: 0,
} as const;

void test("monthly transfers clamp February without losing their original day or time", () => {
  for (const [year, lastDay] of [
    ["2024", "29"],
    ["2025", "28"],
  ] as const) {
    const january = new Date(`${year}-01-31T23:59:54.001Z`);
    const february = nextScheduledOccurrence(monthly, january, january);
    assert.ok(february);
    assert.equal(february.toISOString(), `${year}-02-${lastDay}T23:59:54.001Z`);
    assert.equal(
      nextScheduledOccurrence(monthly, february, january)?.toISOString(),
      `${year}-03-31T23:59:54.001Z`,
    );
  }
});

void test("inclusive end date and occurrence cap are applied to the clamped schedule", () => {
  const first = new Date("2025-01-31T09:00:00Z");
  const last = new Date("2025-02-28T09:00:00Z");
  assert.deepEqual(nextScheduledOccurrence({ ...monthly, endsAt: last }, first, first), last);
  assert.equal(
    nextScheduledOccurrence({ ...monthly, endsAt: new Date(last.getTime() - 1) }, first, first),
    null,
  );
  assert.equal(
    nextScheduledOccurrence(
      { ...monthly, maxOccurrences: 2, completedOccurrences: 1 },
      last,
      first,
    ),
    null,
  );
});

void test("one-off, weekly and custom schedules retain their UTC semantics", () => {
  const first = new Date("2025-12-29T09:00:00Z");
  assert.equal(nextScheduledOccurrence({ ...monthly, frequency: "ONCE" }, first, first), null);
  assert.equal(
    nextScheduledOccurrence({ ...monthly, frequency: "WEEKLY" }, first, first)?.toISOString(),
    "2026-01-05T09:00:00.000Z",
  );
  assert.equal(
    nextScheduledOccurrence(
      { ...monthly, frequency: "CUSTOM_DAYS", intervalDays: 3 },
      first,
      first,
    )?.toISOString(),
    "2026-01-01T09:00:00.000Z",
  );
});
