/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  isPaymentReceiptVerificationCode,
  serializePaymentReceipt,
} from "../src/payment/payment-receipt.js";

test("payment receipts mask the payer and expose a verifiable payload", () => {
  const receipt = serializePaymentReceipt({
    id: "receipt-id",
    publicReference: "rcp_test",
    verificationCode: "abcdefghijklmnopqrstuvwxyz0123456789_-ABCDE",
    amount: 1000n,
    feeAmount: 0n,
    totalAmount: 1000n,
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    status: "ISSUED",
    issuedAt: new Date("2026-08-10T12:00:00.000Z"),
    payment: { publicReference: "pay_test", type: "QR", status: "COMPLETED" },
    merchantProfile: { publicReference: "mrc_test", tradeName: "Mansa Commerce" },
    payer: { profile: { firstName: "Awa", lastName: "Camara" } },
  });
  assert.equal(receipt.payerMasked, "A** C*****");
  assert.equal(receipt.totalAmount, "1000");
  assert.equal(
    receipt.verificationPayload,
    "mansa://payment-receipts/verify/abcdefghijklmnopqrstuvwxyz0123456789_-ABCDE",
  );
});

test("payment receipt verification requires the complete random token", () => {
  assert.equal(isPaymentReceiptVerificationCode("a".repeat(43)), true);
  assert.equal(isPaymentReceiptVerificationCode("a".repeat(42)), false);
  assert.equal(isPaymentReceiptVerificationCode("../receipt-token"), false);
});

test("public receipt verification responses prohibit caching in both controllers", async () => {
  for (const [file, route] of [
    ["../src/payment/payment.controller.ts", "qr-receipts/verify/:verificationCode"],
    ["../src/agent/agent.controller.ts", "cash-receipts/verify/:verificationCode"],
  ] as const) {
    const source = await readFile(new URL(file, import.meta.url), "utf8");
    const start = source.indexOf(`@Get("${route}")`);
    const handler = source.indexOf("verifyReceipt(@Param", start);
    assert.ok(start >= 0 && handler > start, route);
    assert.match(source.slice(start, handler), /@Header\("Cache-Control", "private, no-store"\)/);
  }
});
