import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("closing an expense share revokes only its active collection requests and pending parts", async () => {
  const writes: unknown[] = [];
  let open = true;
  const share = { id: "share-id", publicReference: "exp_reference", participants: [] };
  const db = {
    expenseShare: {
      findFirst: () => Promise.resolve(share),
      updateMany: (query: unknown) => {
        writes.push(query);
        const count = open ? 1 : 0;
        open = false;
        return Promise.resolve({ count });
      },
      findUniqueOrThrow: () => Promise.resolve(share),
    },
    clientPaymentRequest: { updateMany: (query: unknown) => Promise.resolve(writes.push(query)) },
    expenseShareParticipant: {
      updateMany: (query: unknown) => Promise.resolve(writes.push(query)),
    },
  };
  const service = new TransferService(
    {
      ...db,
      $transaction: <T>(callback: (database: typeof db) => Promise<T>) => callback(db),
    } as never,
    {} as never,
  );
  await service.transitionExpenseShare(share.publicReference, "owner", "CLOSED");
  assert.deepEqual(writes, [
    { where: { id: share.id, creatorUserId: "owner", status: "OPEN" }, data: { status: "CLOSED" } },
    {
      where: {
        requesterUserId: "owner",
        reference: share.publicReference,
        idempotencyKey: { startsWith: "expense-share:share-id:" },
        status: "ACTIVE",
      },
      data: { status: "CANCELLED" },
    },
    { where: { expenseShareId: share.id, status: "PENDING" }, data: { status: "CANCELLED" } },
  ]);
  await assert.rejects(
    service.transitionExpenseShare(share.publicReference, "owner", "CANCELLED"),
    ConflictException,
  );
  assert.equal(writes.length, 4);
});
