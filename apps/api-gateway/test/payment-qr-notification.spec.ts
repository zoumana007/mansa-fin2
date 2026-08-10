/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildQrPaymentNotification } from "../src/payment/payment-qr-notification.js";

const base = {
  recipientUserId: "00000000-0000-4000-8000-000000000001",
  paymentId: "00000000-0000-4000-8000-000000000002",
  paymentReference: "pay_test",
  receiptReference: "rcp_test",
  merchantReference: "mrc_test",
  merchantTradeName: "Mansa Commerce",
  amount: 2500n,
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
};

test("QR payment notifications are private, receipt-linked and audience-idempotent", () => {
  const payer = buildQrPaymentNotification({ ...base, audience: "PAYER" });
  const merchant = buildQrPaymentNotification({ ...base, audience: "MERCHANT" });
  assert.equal(payer.sensitivity, "PRIVATE");
  assert.equal(payer.metadata?.receiptReference, "rcp_test");
  assert.notEqual(payer.idempotencyKey, merchant.idempotencyKey);
  assert.match(payer.body, /Mansa Commerce/);
  assert.doesNotMatch(merchant.body, /00000000/);
});
