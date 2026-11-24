import assert from "node:assert/strict";
import test from "node:test";
import { buildScheduledTiming } from "../src/api/scheduled-transfer-form";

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
