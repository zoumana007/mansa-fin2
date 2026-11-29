import assert from "node:assert/strict";
import test from "node:test";
import { parsePendingMansaTransfer } from "../src/api/pending-transfer-record";

void test("pending transfer records retain only a complete retry-safe request", () => {
  const pending = parsePendingMansaTransfer(
    JSON.stringify({
      senderWalletId: "wallet-id",
      recipientHandle: "mansa_recipient",
      amount: "5000",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      idempotencyKey: "client-transfer-key",
      expectedTotalDebit: "5075",
      message: "Partage",
    }),
  );
  assert.deepEqual(pending, {
    senderWalletId: "wallet-id",
    recipientHandle: "mansa_recipient",
    amount: "5000",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    idempotencyKey: "client-transfer-key",
    expectedTotalDebit: "5075",
    message: "Partage",
  });
});

void test("pending transfer records reject corrupt or incomplete storage", () => {
  assert.equal(parsePendingMansaTransfer("not-json"), null);
  assert.equal(parsePendingMansaTransfer(JSON.stringify({ senderWalletId: "wallet-id" })), null);
});
