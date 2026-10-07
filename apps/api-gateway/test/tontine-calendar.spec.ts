import assert from "node:assert/strict";
import test from "node:test";
import { buildTontineCalendar } from "../src/tontine/tontine-calendar.js";

void test("monthly dates clamp February without skipping it and return to the original day in March", () => {
  const start = new Date("2030-01-31T14:25:18.100Z");
  const calendar = buildTontineCalendar(start, "MONTHLY", 3, "09:30", 60);
  assert.deepEqual(
    calendar.map((round) => round.dueAt.toISOString()),
    ["2030-02-28T09:30:00.000Z", "2030-03-31T09:30:00.000Z", "2030-04-30T09:30:00.000Z"],
  );
  assert.equal(start.toISOString(), "2030-01-31T14:25:18.100Z");
  assert.equal(calendar[0]?.graceEndsAt?.toISOString(), "2030-02-28T10:30:00.000Z");
});

void test("monthly calendars handle leap years, year rollover and the original day anchor", () => {
  const leap = buildTontineCalendar(new Date("2028-01-31T00:00:00Z"), "MONTHLY", 2, null, null);
  assert.equal(leap[0]?.dueAt.toISOString(), "2028-02-29T00:00:00.000Z");
  assert.equal(leap[1]?.dueAt.toISOString(), "2028-03-31T00:00:00.000Z");
  const rollover = buildTontineCalendar(new Date("2029-12-30T00:00:00Z"), "MONTHLY", 3, "23:59", 0);
  assert.deepEqual(
    rollover.map((round) => round.dueAt.toISOString()),
    ["2030-01-30T23:59:00.000Z", "2030-02-28T23:59:00.000Z", "2030-03-30T23:59:00.000Z"],
  );
});

void test("daily, weekly and biweekly dates retain UTC intervals across year boundaries", () => {
  for (const [frequency, days] of [
    ["DAILY", 1],
    ["WEEKLY", 7],
    ["BIWEEKLY", 14],
  ] as const) {
    const start = new Date("2029-12-31T12:34:56Z");
    const calendar = buildTontineCalendar(start, frequency, 3, null, null);
    for (const [index, round] of calendar.entries()) {
      assert.equal(round.opensAt.getTime(), start.getTime() + index * days * 86_400_000);
      assert.equal(round.dueAt.getTime(), start.getTime() + (index + 1) * days * 86_400_000);
      assert.equal(round.graceEndsAt, null);
    }
  }
});

void test("explicit due times normalize seconds and grace periods can cross midnight", () => {
  const calendar = buildTontineCalendar(new Date("2030-01-01T10:20:45Z"), "DAILY", 1, "23:45", 90);
  const first = calendar[0];
  assert.ok(first);
  assert.ok(first.graceEndsAt);
  assert.equal(first.dueAt.toISOString(), "2030-01-02T23:45:00.000Z");
  assert.equal(first.graceEndsAt.toISOString(), "2030-01-03T01:15:00.000Z");
  const noGrace = buildTontineCalendar(new Date("2030-01-01T00:00:00Z"), "DAILY", 1, "00:00", 0);
  assert.deepEqual(noGrace[0]?.graceEndsAt, noGrace[0]?.dueAt);
});

void test("invalid due times and negative or fractional grace periods fail closed", () => {
  const start = new Date("2030-01-01T00:00:00Z");
  for (const time of ["24:00", "12:60", "9:00", "", 900, {}, "12:00:00"]) {
    assert.throws(() => buildTontineCalendar(start, "MONTHLY", 2, time, 0), /due time is invalid/);
  }
  for (const minutes of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(
      () => buildTontineCalendar(start, "MONTHLY", 2, "09:00", minutes),
      /grace period is invalid/,
    );
  }
});

void test("invalid dates, turn counts and unsupported schedules cannot produce a calendar", () => {
  assert.throws(() => buildTontineCalendar(new Date("invalid"), "MONTHLY", 2, null, null));
  for (const count of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => buildTontineCalendar(new Date(), "MONTHLY", count, null, null));
  }
  assert.throws(
    () => buildTontineCalendar(new Date(), "CUSTOM_SCHEDULE", 2, null, null),
    /dedicated calendar workflow/,
  );
});

void test("date and grace overflow are rejected rather than persisted as invalid dates", () => {
  assert.throws(
    () => buildTontineCalendar(new Date(8_640_000_000_000_000), "DAILY", 1, null, null),
    /calendar dates are invalid/,
  );
  assert.throws(
    () =>
      buildTontineCalendar(
        new Date("2030-01-01T00:00:00Z"),
        "MONTHLY",
        1,
        null,
        Number.MAX_SAFE_INTEGER,
      ),
    /calendar dates are invalid/,
  );
});
