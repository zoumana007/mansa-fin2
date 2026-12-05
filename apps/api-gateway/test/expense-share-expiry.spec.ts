import assert from "node:assert/strict";
import test from "node:test";

import { TransferService } from "../src/transfer/transfer.service.js";

void test("unsent Mansa parts expire after the collection window without expiring guests or linked requests", async () => {
  const now = new Date("2026-09-26T17:00:00.000Z");
  const calls: unknown[] = [];
  const service = new TransferService(
    {
      expenseShareParticipant: {
        updateMany(input: unknown) {
          calls.push(input);
          return Promise.resolve({ count: 2 });
        },
      },
    } as never,
    {} as never,
  );
  const scope = {
    status: "OPEN",
    OR: [
      { collectionExpiresAt: { lte: now } },
      { collectionExpiresAt: null, createdAt: { lte: new Date("2026-08-27T17:00:00.000Z") } },
    ],
  };
  const expected = (expenseShare: typeof scope & { creatorUserId?: string }) => ({
    where: {
      status: "PENDING",
      userId: { not: null },
      paymentRequestPublicReference: null,
      expenseShare,
    },
    data: { status: "EXPIRED" },
  });
  assert.equal(await service.expireUnsentExpenseShareParts(now, "creator"), 2);
  assert.equal(await service.expireUnsentExpenseShareParts(now), 2);
  assert.deepEqual(calls, [expected({ ...scope, creatorUserId: "creator" }), expected(scope)]);
});

void test("expired collection requests mark pending expense-share participants expired", async () => {
  const calls: unknown[] = [];
  const database = {
    clientPaymentRequest: {
      updateMany: (input: unknown) => {
        calls.push(input);
        return Promise.resolve({ count: 1 });
      },
    },
    expenseShareParticipant: {
      updateMany: (input: unknown) => {
        calls.push(input);
        return Promise.resolve({ count: 1 });
      },
    },
  };
  const service = new TransferService(
    {
      clientPaymentRequest: {
        findMany: () => Promise.resolve([{ id: "request-id", publicReference: "cpr_test" }]),
      },
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never,
    {} as never,
  );

  assert.equal(
    await service.expireDueExpenseShareRequests(new Date("2026-09-26T00:00:00.000Z")),
    1,
  );
  assert.deepEqual(calls.at(1), {
    where: { paymentRequestPublicReference: "cpr_test", status: "PENDING" },
    data: { status: "EXPIRED" },
  });
});
