import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { PaymentService } from "../src/payment/payment.service.js";

const input = {
  payerWalletId: "00000000-0000-4000-8000-000000000001",
  payeeWalletId: "00000000-0000-4000-8000-000000000002",
  amount: "10",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  idempotencyKey: "test-payment-key",
  description: "Test internal payment",
};
void test("QR payment rejects missing or conflicting header before database access", async () => {
  const service = new PaymentService({} as never, {} as never, {} as never, {} as never);
  const qr = {
    payerWalletId: input.payerWalletId,
    qrPayload: "invalid-token",
    idempotencyKey: input.idempotencyKey,
    description: input.description,
  };
  await assert.rejects(service.createQrIdempotent(qr, "user", undefined), BadRequestException);
  await assert.rejects(service.createQrIdempotent(qr, "user", "other-key"), ConflictException);
});
void test("internal payment rejects missing or conflicting header before database access", async () => {
  const service = new PaymentService({} as never, {} as never, {} as never, {} as never);
  await assert.rejects(
    service.createInternalIdempotent(input, "user", undefined),
    BadRequestException,
  );
  await assert.rejects(
    service.createInternalIdempotent(input, "user", "other-payment-key"),
    ConflictException,
  );
});
