import assert from "node:assert/strict";
import test from "node:test";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("scheduled runs are private, cursor-scoped and never confuse an unknown result with a confirmed debit", async () => {
  const publicReference = `str_${"1".repeat(32)}`;
  const cursor = "11111111-1111-4111-8111-111111111111";
  const otherCursor = "22222222-2222-4222-8222-222222222222";
  const scope = { scheduledTransferId: "schedule", scheduledTransfer: { ownerUserId: "owner" } };
  const scheduledAt = new Date("2026-12-01T10:00:00Z");
  const transfer = {
    publicReference: "trf_private",
    initiatedByUserId: "owner",
    status: "COMPLETED",
    completedAt: scheduledAt,
  };
  let queries = 0;
  const base = { scheduledAt, completedAt: null, transfer: null };
  const service = new TransferService(
    {
      scheduledTransfer: {
        findFirst({ where }: { where: { ownerUserId: string; publicReference: string } }) {
          assert.equal(where.publicReference, publicReference);
          return Promise.resolve(where.ownerUserId === "owner" ? { id: "schedule" } : null);
        },
      },
      scheduledTransferRun: {
        findFirst({ where }: { where: { id: string } }) {
          assert.deepEqual(where, { ...scope, id: where.id });
          return Promise.resolve(where.id === cursor ? { id: cursor } : null);
        },
        findMany(input: { where: unknown; cursor: unknown; take: number }) {
          queries++;
          assert.deepEqual(input.where, scope);
          assert.deepEqual(input.cursor, { id: cursor });
          assert.equal(input.take, 31);
          return Promise.resolve([
            { ...base, id: "paid", status: "COMPLETED", transfer },
            { ...base, id: "processing", status: "PROCESSING" },
            {
              ...base,
              id: "unknown",
              status: "FAILED",
              failureCode: "EXECUTION_UNCONFIRMED",
              scheduledTransfer: { status: "ACTIVE", nextExecutionAt: scheduledAt },
            },
            {
              ...base,
              id: "failed",
              status: "FAILED",
              transfer: { ...transfer, status: "FAILED" },
            },
            {
              ...base,
              id: "review",
              status: "FAILED",
              transfer: { ...transfer, status: "UNDER_REVIEW" },
            },
            {
              ...base,
              id: "reversed",
              status: "COMPLETED",
              transfer: { ...transfer, status: "REVERSED" },
            },
            {
              ...base,
              id: "foreign",
              status: "COMPLETED",
              transfer: { ...transfer, initiatedByUserId: "other" },
            },
          ]);
        },
      },
    } as never,
    {} as never,
  );
  await assert.rejects(service.listScheduledRuns(publicReference, "outsider"), /not found/u);
  await assert.rejects(
    service.listScheduledRuns(publicReference, "owner", otherCursor),
    /cursor not found/u,
  );
  assert.equal(queries, 0);
  const page = await service.listScheduledRuns(publicReference, "owner", cursor);
  assert.equal(page.scheduleReference, publicReference);
  assert.deepEqual(
    page.items.map(({ status }) => status),
    ["COMPLETED", "PROCESSING", "UNCONFIRMED", "FAILED", "UNDER_REVIEW", "REVERSED", "UNCONFIRMED"],
  );
  assert.equal(page.items.at(-1)?.transferReference, null);
  assert.equal(page.items[1]?.completedAt, null);
  assert.equal(page.items[2]?.retryPending, true);
  assert.equal(page.items[3]?.retryPending, false);
});
