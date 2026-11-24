import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parsePendingQr } from "../src/api/pending-qr-record";
import { parseCompletedQrPayment } from "../src/api/qr-payment";

void test("QR restoration validates the wallet and preserves the original exact request", () => {
  const intent = {
    command: {
      payerWalletId: "wallet-a",
      qrPayload: `mqr_${"a".repeat(120)}`,
      idempotencyKey: "client-qr-one",
      description: "Paiement QR",
    },
    amount: "9007199254740993",
    currencyCode: "XOF",
  };
  const stored = JSON.stringify({ version: 1, ...intent });
  assert.deepEqual(parsePendingQr(stored, "wallet-a"), intent);
  assert.throws(() => parsePendingQr(stored, "wallet-b"));
  assert.throws(() =>
    parsePendingQr(JSON.stringify({ version: 1, ...intent, amount: 100 }), "wallet-a"),
  );
  assert.equal(parsePendingQr(null, "wallet-a"), null);
});

void test("only a trusted receipt UUID can enable the native PDF action", () => {
  const result = {
    id: "payment",
    publicReference: "pay_test",
    status: "COMPLETED",
    amount: "1000",
    feeAmount: "0",
    currencyCode: "XOF",
    receiptReference: "rcp_test",
  };
  const receiptId = "11111111-1111-4111-8111-111111111111";
  assert.equal(parseCompletedQrPayment({ ...result, receiptId }).receiptId, receiptId);
  assert.equal(
    parseCompletedQrPayment({ ...result, receiptId: "https://example.test" }).receiptId,
    undefined,
  );
  const service = readFileSync(
    new URL("../src/services/pending-qr-payment.ts", import.meta.url),
    "utf8",
  );
  assert.ok(
    service.indexOf("await SecureStore.setItemAsync") < service.indexOf("await payMerchantQr"),
  );
  assert.ok(
    service.indexOf("payment.amount !== intent.amount") <
      service.lastIndexOf("await SecureStore.deleteItemAsync"),
  );
});
