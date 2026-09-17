import assert from "node:assert/strict";
import test from "node:test";

import { buildCashReceiptShareMessage } from "../src/utils/cash-receipt";

void test("cash receipt sharing contains verification metadata and no customer identity", () => {
  const message = buildCashReceiptShareMessage({
    id: "receipt-id",
    reference: "rcp_123",
    operationType: "WITHDRAWAL",
    agentReference: "agt_123",
    amount: "10000",
    feeAmount: "100",
    total: "10100",
    currencyCode: "XOF",
    status: "COMPLETED",
    issuedAt: "2026-09-17T12:00:00.000Z",
    verificationPayload: "mansa://cash-receipts/verify/opaque-token",
  });

  assert.match(message, /rcp_123/);
  assert.match(message, /mansa:\/\/cash-receipts\/verify\/opaque-token/);
  assert.equal(message.includes("agt_123"), false);
});
