import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("accepted requests replay the original payer and audited quote without another debit", async () => {
  let reads = 0;
  const input = {
    payerWalletId: "wallet-a",
    idempotencyKey: "original-key",
    pricingRuleId: "pricing-a",
    amount: "1000",
    expectedTotalDebit: "1010",
  };
  const item = {
    id: "request-id",
    publicReference: "cpr_x",
    amount: null,
    status: "ACCEPTED",
    expiresAt: new Date("2020-01-01"),
    acceptedPayment: {
      status: "COMPLETED",
      initiatedByUserId: "payer-a",
      payerWalletId: "wallet-a",
      idempotencyKey: "client-payment-request:request-id:original-key",
      amount: 1000n,
    },
    requester: {},
  };
  const db = {
    clientPaymentRequest: { findUnique: () => Promise.resolve(item) },
    clientPaymentRequestAudit: {
      findFirst: () => {
        reads++;
        return Promise.resolve({ details: { pricingRuleId: "pricing-a", totalDebit: "1010" } });
      },
    },
  };
  const prisma = {
    $transaction: <T>(callback: (transaction: typeof db) => Promise<T>) => callback(db),
  };
  const service = new TransferService(prisma as never, {} as never);
  const accepted = await service.acceptClientPaymentRequest(item.publicReference, input, "payer-a");
  assert.equal(accepted.status, "ACCEPTED");
  assert.equal("acceptedPayment" in accepted, false);
  await assert.rejects(
    service.acceptClientPaymentRequest(item.publicReference, input, "payer-b"),
    ConflictException,
  );
  await assert.rejects(
    service.acceptClientPaymentRequest(
      item.publicReference,
      { ...input, expectedTotalDebit: "1011" },
      "payer-a",
    ),
    ConflictException,
  );
  await assert.rejects(
    service.acceptClientPaymentRequest(
      item.publicReference,
      { ...input, idempotencyKey: "different-key" },
      "payer-a",
    ),
    ConflictException,
  );
  assert.equal(reads, 2);
});
