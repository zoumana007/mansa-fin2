import assert from "node:assert/strict";
import test from "node:test";
import { nextSavingsRuleOccurrence } from "../src/savings/savings-rule-calendar.js";
const rule = {
  frequency: "MONTHLY" as const,
  intervalDays: null,
  endsAt: null,
  maxOccurrences: null,
  completedOccurrences: 0,
};
void test("monthly savings clamps February and restores the original day without skipping months", () => {
  for (const [year, february] of [
    [2027, 28],
    [2028, 29],
  ] as const) {
    const anchor = new Date(`${String(year)}-01-31T17:45:12.123Z`);
    const feb = nextSavingsRuleOccurrence(rule, anchor, anchor);
    assert.equal(feb?.toISOString(), `${String(year)}-02-${String(february)}T17:45:12.123Z`);
    assert.ok(feb);
    assert.equal(
      nextSavingsRuleOccurrence(rule, feb, anchor)?.toISOString(),
      `${String(year)}-03-31T17:45:12.123Z`,
    );
  }
  const december = new Date("2026-12-31T12:00:00.000Z");
  assert.equal(
    nextSavingsRuleOccurrence(rule, december, december)?.toISOString(),
    "2027-01-31T12:00:00.000Z",
  );
});
void test("weekly/custom UTC intervals preserve times and explicit schedule endings", () => {
  const start = new Date("2027-03-25T17:45:12.123Z");
  assert.equal(
    nextSavingsRuleOccurrence({ ...rule, frequency: "WEEKLY" }, start, start)?.toISOString(),
    "2027-04-01T17:45:12.123Z",
  );
  assert.equal(
    nextSavingsRuleOccurrence(
      { ...rule, frequency: "CUSTOM_DAYS", intervalDays: 14 },
      start,
      start,
    )?.toISOString(),
    "2027-04-08T17:45:12.123Z",
  );
  assert.equal(nextSavingsRuleOccurrence({ ...rule, maxOccurrences: 1 }, start, start), null);
  assert.equal(
    nextSavingsRuleOccurrence({ ...rule, endsAt: new Date("2027-04-01Z") }, start, start),
    null,
  );
  assert.equal(
    nextSavingsRuleOccurrence(
      { ...rule, endsAt: new Date("2027-04-25T17:45:12.123Z") },
      start,
      start,
    )?.toISOString(),
    "2027-04-25T17:45:12.123Z",
  );
});
void test("invalid or overflowing savings calendars fail rather than scheduling invalid dates", () => {
  const start = new Date("2027-01-01Z");
  for (const intervalDays of [null, 0, -1, 1.5, Number.MAX_SAFE_INTEGER])
    assert.throws(() =>
      nextSavingsRuleOccurrence({ ...rule, frequency: "CUSTOM_DAYS", intervalDays }, start, start),
    );
  assert.throws(() => nextSavingsRuleOccurrence(rule, new Date("invalid"), start));
  assert.throws(() => nextSavingsRuleOccurrence(rule, start, new Date("invalid")));
});
