import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { matchesPendingQr, parsePendingQr } from "../src/api/pending-qr-record";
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
  assert.equal(
    matchesPendingQr(intent, {
      currencyCode: intent.currencyCode,
      amount: intent.amount,
      command: intent.command,
    }),
    true,
  );
  assert.equal(
    matchesPendingQr(intent, {
      ...intent,
      command: { ...intent.command, idempotencyKey: "client-qr-two" },
    }),
    false,
  );
  assert.equal(matchesPendingQr(intent, { ...intent, amount: "9007199254740992" }), false);
});

void test("a confirmed QR with failed cleanup keeps a local-only action and blocks a new payment", () => {
  const screen = readFileSync(
    new URL("../src/screens/QrPaymentScreen.tsx", import.meta.url),
    "utf8",
  );
  const service = readFileSync(
    new URL("../src/services/pending-qr-payment.ts", import.meta.url),
    "utf8",
  );
  const cleanup = service.slice(
    service.indexOf("export async function closePendingQr"),
    service.indexOf("export async function submitPendingQr"),
  );
  assert.match(cleanup, /matchesPendingQr\(previous, intent\)/u);
  assert.match(cleanup, /SecureStore\.deleteItemAsync/u);
  assert.doesNotMatch(cleanup, /payMerchantQr|verifyPendingMerchantQr/u);
  assert.match(service, /state: "COMPLETED" as const, payment, closed/u);
  assert.match(service, /return \{ \.\.\.checked, closed \}/u);
  assert.match(screen, /await closePendingQr\(session, closure\)/u);
  assert.match(screen, /disabled=\{closure !== null\}/u);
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
