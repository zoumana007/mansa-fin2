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

void test("the recovery check only releases a QR when expiration wins the same conditional write", async () => {
  const now = new Date("2026-11-24T12:00:00.000Z");
  for (const count of [0, 1]) {
    let writes = 0;
    let audits = 0;
    const database = {
      merchantQrCode: {
        findFirst: () =>
          Promise.resolve({
            id: "qr-id",
            merchantProfileId: "merchant",
            status: "ACTIVE",
            expiresAt: new Date("2020-01-01T00:00:00.000Z"),
            consumedAt: null,
            paymentId: null,
          }),
        updateMany: (query: unknown) => {
          writes++;
          assert.deepEqual(query, {
            where: {
              id: "qr-id",
              status: "ACTIVE",
              paymentId: null,
              consumedAt: null,
              expiresAt: { lte: now },
            },
            data: { status: "EXPIRED" },
          });
          return Promise.resolve({ count });
        },
      },
      merchantAudit: {
        create: () => {
          audits++;
          return Promise.resolve({});
        },
      },
    };
    const db = {
      payment: { findUnique: () => Promise.resolve(null) },
      wallet: { findFirst: () => Promise.resolve({ id: "wallet-a" }) },
      $transaction: <T>(callback: (db: typeof database) => Promise<T>, options: unknown) => {
        assert.deepEqual(options, { isolationLevel: "Serializable" });
        return callback(database);
      },
    };
    const service = new PaymentService(
      db as never,
      {} as never,
      { get: () => "test-secret" } as never,
      {} as never,
    );
    assert.deepEqual(await service.resolvePendingQr(input, "payer-a", now), {
      state: count === 1 ? "NOT_EXECUTED" : "UNKNOWN",
    });
    assert.equal(writes, 1);
    assert.equal(audits, count);
  }
});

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
  const resolution = await service.resolvePendingQr(input, "payer-a");
  assert.equal(resolution.state, "COMPLETED");
  if (resolution.state !== "COMPLETED") assert.fail("Le reçu existant doit être retrouvé.");
  assert.equal(resolution.payment.receiptId, "receipt-id");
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
