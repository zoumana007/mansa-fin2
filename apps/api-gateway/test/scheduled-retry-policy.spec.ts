import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("scheduled retry policy is versioned, bounds its values and audits the operator's change", async () => {
  let policy = { delayMinutes: 5, maxRetries: 3, version: 1, updatedAt: new Date() };
  const audit: unknown[] = [];
  const database = {
    scheduledTransferRetryPolicy: {
      findUnique: () => Promise.resolve({ ...policy }),
      updateManyAndReturn: ({
        where,
        data,
      }: {
        where: { version: number };
        data: { delayMinutes: number; maxRetries: number };
      }) => {
        if (where.version !== policy.version) return Promise.resolve([]);
        policy = {
          ...policy,
          delayMinutes: data.delayMinutes,
          maxRetries: data.maxRetries,
          version: policy.version + 1,
        };
        return Promise.resolve([policy]);
      },
    },
    accessAudit: {
      create: ({ data }: { data: unknown }) => {
        audit.push(data);
        return Promise.resolve();
      },
    },
  };
  const service = new TransferService(
    {
      ...database,
      $transaction: <T>(callback: (db: typeof database) => Promise<T>) => callback(database),
    } as never,
    {} as never,
  );
  const input = { delayMinutes: 15, maxRetries: 0, version: 1, reason: "  Incident partenaire  " };
  await assert.rejects(
    service.updateScheduledRetryPolicy({ ...input, maxRetries: 21 }, "operator"),
    BadRequestException,
  );
  const updated = await service.updateScheduledRetryPolicy(input, "operator");
  assert.equal(updated.version, 2);
  assert.equal(updated.maxRetries, 0);
  await assert.rejects(service.updateScheduledRetryPolicy(input, "operator"), ConflictException);
  assert.deepEqual(audit, [
    {
      actorUserId: "operator",
      action: "transfer.scheduled-retry.update",
      targetType: "scheduled_transfer_retry_policy",
      targetId: "default",
      reason: "Incident partenaire",
      previousValue: { delayMinutes: 5, maxRetries: 3, version: 1 },
      newValue: { delayMinutes: 15, maxRetries: 0, version: 2 },
    },
  ]);
});
