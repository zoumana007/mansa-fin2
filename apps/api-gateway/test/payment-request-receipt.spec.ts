import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { issueRequestTransferReceipt } from "../src/transfer/payment-request-confirmation.js";

void test("issues a standard receipt from a posted internal payment and never posts another debit", async () => {
  const writes: Record<string, unknown>[] = [];
  const database = {
    transfer: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        writes.push(data);
        return Promise.resolve({ id: "transfer", ...data });
      },
    },
    transferReceipt: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        writes.push(data);
        return Promise.resolve({ id: "receipt", status: "ISSUED", ...data });
      },
    },
    transferAudit: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        writes.push(data);
        return Promise.resolve({});
      },
    },
  };
  const payment = {
    id: "payment",
    status: "COMPLETED",
    initiatedByUserId: "payer",
    publicReference: "pay_original",
    amount: "5000",
    feeAmount: "75",
    currencyCode: "XOF",
    completedAt: new Date("2026-11-25T08:00:00.000Z"),
    ledgerTransactionId: "ledger",
  };
  const context = {
    requestId: "request",
    payerUserId: "payer",
    requesterUserId: "requester",
    requesterHandle: "mansa_requester",
    payerWalletId: "payer-wallet",
    amount: "5000",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    reason: "Repas",
    feeAmount: 50n,
    taxAmount: 25n,
  };
  await assert.rejects(
    issueRequestTransferReceipt(
      database as never,
      { ...payment, ledgerTransactionId: null },
      context,
    ),
    ConflictException,
  );
  await assert.rejects(
    issueRequestTransferReceipt(database as never, { ...payment, feeAmount: "76" }, context),
    ConflictException,
  );
  assert.equal(writes.length, 0);
  const receipt = await issueRequestTransferReceipt(database as never, payment, context);
  assert.equal(writes.length, 3);
  assert.equal(writes[0]?.paymentId, "payment");
  assert.equal(writes[1]?.totalAmount, 5075n);
  assert.equal(writes[1].recipientUserId, "requester");
  assert.equal(writes[2]?.action, "transfer.payment_request.receipt_issued");
  assert.equal(receipt.id, "receipt");
  assert.equal(receipt.amount, "5000");
});
