import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("expense reminders reserve one slot transactionally and honor opt-outs and cooldown", async () => {
  const participant = {
    id: "part",
    status: "PENDING",
    userId: "recipient",
    paymentRequestPublicReference: "request",
    amount: 50n,
    reminderCount: 0,
    lastRemindedAt: null as Date | null,
  };
  let disabled = 3;
  let notifications = 0;
  let available = true;
  let reminderLimit = 4;
  const db = {
    expenseShare: {
      findFirst: () => Promise.resolve({ id: "share", participants: [participant] }),
    },
    clientPaymentRequest: {
      findFirst: () => Promise.resolve(available ? { expiresAt: new Date("2035-01-01") } : null),
    },
    notificationPreference: { count: () => Promise.resolve(disabled) },
    expenseShareParticipant: {
      updateManyAndReturn: ({
        where,
        data,
      }: {
        where: { reminderCount: number };
        data: { lastRemindedAt: Date };
      }) => {
        if (where.reminderCount !== participant.reminderCount) return Promise.resolve([]);
        participant.reminderCount += 1;
        participant.lastRemindedAt = data.lastRemindedAt;
        return Promise.resolve([{ ...participant }]);
      },
    },
  };
  const prisma = {
    $transaction: <T>(
      callback: (database: typeof db) => Promise<T>,
      opts: { isolationLevel: string },
    ) => {
      assert.equal(opts.isolationLevel, "Serializable");
      return callback(db);
    },
  };
  const service = new TransferService(
    prisma as never,
    {} as never,
    {
      createWithClient: (
        database: unknown,
        notification: { idempotencyKey: string; expiresAt: string },
      ) => {
        assert.equal(database, db);
        assert.equal(
          notification.idempotencyKey,
          `expense-share-reminder:part:${String(participant.reminderCount)}`,
        );
        assert.equal(notification.expiresAt, "2035-01-01T00:00:00.000Z");
        notifications++;
        return Promise.resolve();
      },
    } as never,
    undefined,
    { read: () => Promise.resolve({ reminderLimit, reminderCooldownHours: 2 }) } as never,
  );
  await assert.rejects(
    service.remindExpenseShareParticipant("ref", "part", "owner"),
    ConflictException,
  );
  assert.equal(participant.reminderCount, 0);
  disabled = 0;
  const outcomes = await Promise.allSettled([
    service.remindExpenseShareParticipant("ref", "part", "owner"),
    service.remindExpenseShareParticipant("ref", "part", "owner"),
  ]);
  assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 1);
  assert.equal(notifications, 1);
  await assert.rejects(
    service.remindExpenseShareParticipant("ref", "part", "owner"),
    ConflictException,
  );
  participant.lastRemindedAt = null;
  participant.reminderCount = 4;
  await assert.rejects(
    service.remindExpenseShareParticipant("ref", "part", "owner"),
    ConflictException,
  );
  participant.reminderCount = 3;
  participant.lastRemindedAt = new Date(Date.now() - 3 * 3_600_000);
  assert.equal(
    (await service.remindExpenseShareParticipant("ref", "part", "owner")).reminderCount,
    4,
  );
  participant.reminderCount = 1;
  participant.lastRemindedAt = null;
  reminderLimit = 0;
  await assert.rejects(service.remindExpenseShareParticipant("ref", "part", "owner"), /disabled/u);
  reminderLimit = 4;
  participant.reminderCount = 1;
  available = false;
  await assert.rejects(
    service.remindExpenseShareParticipant("ref", "part", "owner"),
    ConflictException,
  );
  assert.equal(notifications, 2);
});
