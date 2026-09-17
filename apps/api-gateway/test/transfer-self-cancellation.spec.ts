import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";

import { TransferService } from "../src/transfer/transfer.service.js";

void test("self cancellation only transitions a non-executed owned transfer", async () => {
  const updates: unknown[] = [];
  const database = {
    transfer: {
      updateMany: ({ where, data }: { where: unknown; data: unknown }) => {
        updates.push({ where, data });
        return Promise.resolve({ count: 1 });
      },
      findFirst: () =>
        Promise.resolve({
          id: "transfer-id",
          amount: 5_000n,
          status: "CANCELLED",
          initiatedByUserId: "user-id",
        }),
    },
    transferAudit: { create: () => Promise.resolve({ id: "audit-id" }) },
  };
  const service = new TransferService(
    {
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never,
    {} as never,
  );

  const cancelled = await service.cancelSelf("transfer-id", "user-id");

  assert.equal(cancelled.status, "CANCELLED");
  assert.deepEqual(updates, [
    {
      where: {
        id: "transfer-id",
        initiatedByUserId: "user-id",
        status: { in: ["UNDER_REVIEW", "PENDING_CONFIRMATION"] },
      },
      data: { status: "CANCELLED", failureCode: "CANCELLED_BY_USER" },
    },
  ]);
});

void test("self cancellation fails closed after execution or when ownership is absent", async () => {
  const database = {
    transfer: { updateMany: () => Promise.resolve({ count: 0 }) },
  };
  const service = new TransferService(
    {
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never,
    {} as never,
  );

  await assert.rejects(
    service.cancelSelf("transfer-id", "other-user-id"),
    (error: unknown) => error instanceof ConflictException,
  );
});
