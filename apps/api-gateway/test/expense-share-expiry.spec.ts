import assert from "node:assert/strict";
import test from "node:test";

import { TransferService } from "../src/transfer/transfer.service.js";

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
