import assert from "node:assert/strict";
import test from "node:test";
import {
  buildScheduledTiming,
  formatScheduledExecution,
  scheduledCalendarDays,
} from "../src/api/scheduled-transfer-form";

void test("calendar traverses the end of the month using local dates without duplicates", () => {
  const days = scheduledCalendarDays(new Date(2030, 9, 26, 23, 45));
  assert.equal(days.length, 14);
  assert.deepEqual(
    days.slice(0, 7).map((day) => day.getDate()),
    [27, 28, 29, 30, 31, 1, 2],
  );
  assert.ok(days.every((day) => day.getHours() === 12));
});

void test("invalid server dates render a fallback rather than crashing the calendar", () => {
  assert.equal(formatScheduledExecution("invalid"), "Date à vérifier");
  assert.notEqual(formatScheduledExecution("2030-10-27T09:00:00.000Z"), "Date à vérifier");
});

const input = {
  frequency: "CUSTOM_DAYS" as const,
  date: "2030-04-30",
  time: "09:00",
  intervalDays: "7",
  endDate: "2030-05-31",
  maxOccurrences: "5",
};

void test("converts local dates and recurrence bounds to the API contract", () => {
  assert.deepEqual(buildScheduledTiming(input, 0), {
    firstExecutionAt: new Date("2030-04-30T09:00:00").toISOString(),
    endsAt: new Date("2030-05-31T23:59:59").toISOString(),
    intervalDays: 7,
    maxOccurrences: 5,
  });
  assert.deepEqual(buildScheduledTiming({ ...input, frequency: "ONCE" }, 0), {
    firstExecutionAt: new Date("2030-04-30T09:00:00").toISOString(),
  });
  assert.equal(buildScheduledTiming({ ...input, frequency: "WEEKLY" }, 0).intervalDays, undefined);
});

void test("rejects rollover dates, nonfuture runs and invalid frequency bounds", () => {
  assert.throws(() => buildScheduledTiming({ ...input, date: "2030-02-30" }, 0), /futures/);
  assert.throws(() => buildScheduledTiming(input, Date.parse("2030-05-01")), /futures/);
  assert.throws(() => buildScheduledTiming({ ...input, endDate: "2030-04-29" }, 0), /date de fin/);
  assert.throws(() => buildScheduledTiming({ ...input, intervalDays: "366" }, 0), /365/);
  assert.throws(() => buildScheduledTiming({ ...input, maxOccurrences: "1e2" }, 0), /10 000/);
});
