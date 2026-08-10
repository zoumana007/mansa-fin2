import assert from "node:assert/strict";
import test from "node:test";

import { isCashReceiptVerificationCode, serializeCashReceipt } from "../src/agent/cash-receipt.js";

void test("cash receipts mask the customer and expose a verifiable QR payload", () => {
  const receipt = serializeCashReceipt({
    id: "c57f85b1-7699-4b06-b0f5-c604ac8aeef1",
    publicReference: "rcp_123",
    verificationCode: "abcdefghijklmnopqrstuvwxyz0123456789_-ABCDE",
    operationType: "DEPOSIT",
    amount: 10_000n,
    feeAmount: 100n,
    agentCommissionAmount: 50n,
    customerAmount: 9_900n,
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    status: "COMPLETED",
    issuedAt: new Date("2026-08-10T12:00:00.000Z"),
    cashAgent: { publicReference: "agt_123" },
    customer: { profile: { firstName: "Awa", lastName: "Camara" } },
  });

  assert.equal(receipt.customerMasked, "A** C*****");
  assert.equal(receipt.total, "9900");
  assert.equal(
    receipt.verificationPayload,
    "mansa://cash-receipts/verify/abcdefghijklmnopqrstuvwxyz0123456789_-ABCDE",
  );
});

void test("cash receipt verification codes require the full random token", () => {
  assert.equal(isCashReceiptVerificationCode("a".repeat(43)), true);
  assert.equal(isCashReceiptVerificationCode("a".repeat(42)), false);
  assert.equal(isCashReceiptVerificationCode("../cash-receipt-token"), false);
});
