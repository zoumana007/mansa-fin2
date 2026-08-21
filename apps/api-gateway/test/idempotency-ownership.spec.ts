import assert from "node:assert/strict";
import test from "node:test";
import { NotFoundException } from "@nestjs/common";

import { PaymentService } from "../src/payment/payment.service.js";
import { TransferService } from "../src/transfer/transfer.service.js";

const existingOperation = {
  id: "operation-id",
  requestHash: "irrelevant-for-foreign-owner",
  amount: 1_000n,
  feeAmount: 0n,
  initiatedByUserId: "original-user-id",
};

void test("an idempotent payment is never returned to another user", async () => {
  const prisma = {
    payment: { findUnique: () => Promise.resolve(existingOperation) },
  };
  const service = new PaymentService(prisma as never, {} as never, {} as never, {} as never);

  await assert.rejects(
    service.createInternal(
      {
        payerWalletId: "00000000-0000-4000-8000-000000000001",
        payeeWalletId: "00000000-0000-4000-8000-000000000002",
        amount: "1000",
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        idempotencyKey: "shared-key",
        description: "Test",
      },
      "other-user-id",
    ),
    (error: unknown) => error instanceof NotFoundException,
  );
});

void test("an idempotent transfer is never returned to another user", async () => {
  const prisma = {
    transfer: {
      findUnique: () => Promise.resolve(existingOperation),
    },
  };
  const service = new TransferService(prisma as never, {} as never);

  await assert.rejects(
    service.createMansa(
      {
        senderWalletId: "00000000-0000-4000-8000-000000000001",
        recipientHandle: "recipient",
        amount: "1000",
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        idempotencyKey: "shared-key",
      },
      "other-user-id",
    ),
    (error: unknown) => error instanceof NotFoundException,
  );
});
