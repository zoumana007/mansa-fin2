import assert from "node:assert/strict";
import test from "node:test";
import type { CreateMansaTransferDto } from "../src/transfer/dto/transfer.dto.js";
import { TransferService } from "../src/transfer/transfer.service.js";

for (const [maxRetries, alwaysFails] of [
  [0, true],
  [1, true],
  [2, false],
] as const) {
  void test(`an interrupted debit respects the configured retry cap (${String(maxRetries)})`, async () => {
    const occurrence = new Date("2020-01-01T09:00:00.000Z");
    const schedule = {
      id: "schedule",
      status: "ACTIVE",
      nextExecutionAt: occurrence,
      senderWalletId: "wallet",
      recipientHandle: "recipient",
      amount: 500n,
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "sandbox",
      message: null,
      ownerUserId: "owner",
      frequency: "ONCE",
      maxOccurrences: null,
      completedOccurrences: 0,
      failureAttempts: 0,
    };
    const run = { id: "run", status: "PROCESSING", updatedAt: new Date(), transferId: null };
    let delayMinutes = 5;
    let exists = false;
    const keys: string[] = [];
    const db = {
      scheduledTransferRetryPolicy: {
        findUnique: () => Promise.resolve({ delayMinutes, maxRetries }),
      },
      scheduledTransfer: {
        findMany: () => Promise.resolve(schedule.status === "ACTIVE" ? [{ id: schedule.id }] : []),
        findFirst: () => Promise.resolve({ ...schedule }),
        updateMany: ({
          data,
          where,
        }: {
          data: { status?: string };
          where: { failureAttempts?: number };
        }) => {
          if (
            where.failureAttempts !== undefined &&
            where.failureAttempts !== schedule.failureAttempts
          )
            return Promise.resolve({ count: 0 });
          if (data.status !== undefined) schedule.status = data.status;
          return Promise.resolve({ count: 1 });
        },
        update: ({
          data,
        }: {
          data: {
            failureAttempts?: number | { increment: number };
            completedOccurrences?: { increment: number };
            nextExecutionAt?: Date;
          };
        }) => {
          if (typeof data.failureAttempts === "number")
            schedule.failureAttempts = data.failureAttempts;
          else schedule.failureAttempts += data.failureAttempts?.increment ?? 0;
          schedule.completedOccurrences += data.completedOccurrences?.increment ?? 0;
          schedule.nextExecutionAt = data.nextExecutionAt ?? schedule.nextExecutionAt;
          return Promise.resolve(schedule);
        },
      },
      scheduledTransferRun: {
        findUnique: () => Promise.resolve(exists ? { ...run } : null),
        create: () => {
          exists = true;
          return Promise.resolve({ ...run });
        },
        update: ({ data }: { data: Partial<typeof run> }) => {
          Object.assign(run, data);
          return Promise.resolve({ ...run });
        },
        updateMany: ({
          where,
          data,
        }: {
          where: Partial<typeof run>;
          data: Partial<typeof run>;
        }) => {
          if (where.status !== run.status || where.updatedAt?.getTime() !== run.updatedAt.getTime())
            return Promise.resolve({ count: 0 });
          Object.assign(run, data);
          return Promise.resolve({ count: 1 });
        },
      },
    };
    let tail = Promise.resolve();
    const service = new TransferService(
      {
        ...db,
        $transaction: <T>(callback: (database: typeof db) => Promise<T>) => {
          const next = tail.then(() => callback(db));
          tail = next.then(
            () => undefined,
            () => undefined,
          );
          return next;
        },
      } as never,
      {} as never,
    );
    Object.assign(service, {
      createMansa: (input: CreateMansaTransferDto) => {
        keys.push(input.idempotencyKey);
        return keys.length === 1 || alwaysFails
          ? Promise.reject(new Error("Outcome unknown"))
          : Promise.resolve({
              id: "transfer",
              publicReference: "existing-transfer",
              status: "COMPLETED",
            });
      },
    });
    await service.runDueScheduledTransfers();
    assert.equal(run.status, "FAILED");
    assert.equal(schedule.nextExecutionAt.toISOString(), occurrence.toISOString());
    if (maxRetries === 0) {
      assert.equal(schedule.status, "PAUSED");
      await service.runDueScheduledTransfers();
      assert.equal(keys.length, 1);
      return;
    }
    await service.runDueScheduledTransfers();
    assert.equal(keys.length, 1, "a fresh failed attempt cannot immediately be reclaimed");
    run.updatedAt = new Date(Date.now() - 6 * 60_000);
    delayMinutes = 10;
    await service.runDueScheduledTransfers();
    assert.equal(keys.length, 1, "an updated policy is used on the next claim");
    delayMinutes = 5;
    await Promise.all([service.runDueScheduledTransfers(), service.runDueScheduledTransfers()]);
    if (alwaysFails) {
      assert.equal(schedule.status, "PAUSED");
      assert.equal(schedule.completedOccurrences, 0);
      assert.equal(keys.length, 2);
      assert.equal(keys[0], keys[1]);
      return;
    }
    await service.runDueScheduledTransfers();
    assert.deepEqual(keys, Array<string>(2).fill(`scheduled:schedule:${occurrence.toISOString()}`));
    assert.equal(schedule.completedOccurrences, 1);
    assert.equal(schedule.status, "COMPLETED");
  });
}
