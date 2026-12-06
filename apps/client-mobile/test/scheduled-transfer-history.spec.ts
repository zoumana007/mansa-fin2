import assert from "node:assert/strict";
import test from "node:test";
import { scheduledUpcomingEntries } from "../src/api/scheduled-transfer-form";
import { getScheduledTransferRuns, type ScheduledTransfer } from "../src/api/transfers";

const reference = `str_${"a".repeat(32)}`;
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture",
  payerWalletId: "wallet",
};
const id = "11111111-1111-4111-8111-111111111111";
const row = {
  id,
  scheduledAt: "2026-12-08T10:00:00Z",
  completedAt: null,
  status: "UNCONFIRMED",
  transferReference: null,
};

void test("the calendar shows only active server dates, flags late dates and does not invent an execution", () => {
  const base: ScheduledTransfer = {
    publicReference: reference,
    recipientHandle: "ami",
    amount: "500",
    currencyCode: "XOF",
    frequency: "ONCE",
    nextExecutionAt: row.scheduledAt,
    status: "ACTIVE",
    completedOccurrences: 0,
  };
  assert.deepEqual(
    scheduledUpcomingEntries(
      [
        base,
        { ...base, status: "PAUSED" },
        { ...base, status: "COMPLETED" },
        { ...base, nextExecutionAt: "invalid" },
      ],
      Date.parse("2026-12-09T00:00:00Z"),
    ),
    [{ item: base, time: Date.parse(row.scheduledAt), overdue: true }],
  );
});

void test("history requires the exact schedule and a real linked reference for a confirmed execution", async () => {
  const read = (items: unknown[], scheduleReference = reference) =>
    getScheduledTransferRuns(session, reference, undefined, (url, init) => {
      assert.equal(url, `https://api.mansa.test/v1/transfers/scheduled/${reference}/runs`);
      assert.equal(init?.cache, "no-store");
      return Promise.resolve(Response.json({ scheduleReference, items, nextCursor: null }));
    });
  assert.deepEqual(await read([row]), { items: [row], nextCursor: null });
  const pending = { ...row, status: "UNCONFIRMED", retryPending: true };
  assert.deepEqual(await read([pending]), { items: [pending], nextCursor: null });
  await assert.rejects(read([{ ...pending, status: "UNDER_REVIEW" }]), /confirmé/u);
  await assert.rejects(read([row], `str_${"b".repeat(32)}`), /confirmé/u);
  await assert.rejects(read([{ ...row, status: "COMPLETED" }]), /confirmé/u);
});
