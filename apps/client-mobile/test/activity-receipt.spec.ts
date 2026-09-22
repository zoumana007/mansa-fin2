import assert from "node:assert/strict";
import test from "node:test";
import { buildActivityReceiptShareMessage } from "../src/utils/activity-receipt";

void test("receipt sharing contains only verifiable receipt metadata", () => {
  const message = buildActivityReceiptShareMessage({
    kind: "PAYMENT",
    value: {
      id: "receipt-id",
      reference: "rec_123",
      paymentReference: "pay_123",
      paymentType: "QR",
      paymentStatus: "COMPLETED",
      merchant: { reference: "merchant_123", tradeName: "Marchand Mansa" },
      payerMasked: "A. C.",
      amount: "100",
      feeAmount: "2",
      totalAmount: "102",
      currencyCode: "XOF",
      countryCode: "ML",
      status: "ISSUED",
      issuedAt: "2026-01-01T00:00:00.000Z",
      verificationPayload: "mansa://payment-receipts/verify/token",
      supportReference: "rec_123",
    },
  });
  assert.match(message, /rec_123/);
  assert.match(message, /pay_123/);
  assert.match(message, /mansa:\/\/payment-receipts\/verify\/token/);
  assert.equal(message.includes("A. C."), false);
  assert.equal(message.includes("Marchand Mansa"), false);
});
