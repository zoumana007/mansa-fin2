import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { signMerchantQr } from "../src/merchant/merchant-qr.js";
import { PaymentService } from "../src/payment/payment.service.js";

const input = {
  payerWalletId: "wallet-a",
  idempotencyKey: "original-key",
  description: "Paiement QR",
  qrPayload: signMerchantQr(
    {
      version: 1,
      qrReference: "qr-a",
      merchantReference: "merchant-a",
      transactionReference: "sale-a",
      amount: "1000",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "development",
      expiresAt: "2020-01-01T00:00:00.000Z",
      nonce: "nonce",
    },
    "test-secret",
  ),
};

void test("expired signed QR returns only the same payer's existing payment and can never post a new one", async () => {
  let transactionCalls = 0;
  const db = {
    payment: {
      findUnique: ({
        where: { environment_initiatedByUserId_idempotencyKey: key },
      }: {
        where: {
          environment_initiatedByUserId_idempotencyKey: {
            environment: string;
            initiatedByUserId: string;
            idempotencyKey: string;
          };
        };
      }) => {
        if (
          key.initiatedByUserId !== "payer-a" ||
          key.idempotencyKey !== input.idempotencyKey ||
          key.environment !== "development"
        )
          return Promise.resolve(null);
        return Promise.resolve({
          initiatedByUserId: "payer-a",
          requestHash: createHash("sha256")
            .update(JSON.stringify([input.payerWalletId, "qr-a", input.description]))
            .digest("hex"),
          amount: 1000n,
          feeAmount: 0n,
          receipt: { id: "receipt-id", publicReference: "rcp_test" },
        });
      },
    },
    $transaction: () => {
      transactionCalls++;
      throw new Error("must not post");
    },
  };
  const service = new PaymentService(
    db as never,
    {} as never,
    { get: () => "test-secret" } as never,
    {} as never,
  );
  assert.equal((await service.createQr(input, "payer-a")).receiptReference, "rcp_test");
  assert.equal((await service.createQr(input, "payer-a")).receiptId, "receipt-id");
  await assert.rejects(service.createQr(input, "payer-b"), BadRequestException);
  await assert.rejects(
    service.createQr({ ...input, description: "Autre demande" }, "payer-a"),
    ConflictException,
  );
  await assert.rejects(
    service.createQr({ ...input, idempotencyKey: "new-key" }, "payer-a"),
    BadRequestException,
  );
  assert.equal(transactionCalls, 0);
});
