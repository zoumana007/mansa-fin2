import assert from "node:assert/strict";
import test from "node:test";

import { PaymentRequestStatus } from "../src/generated/prisma/enums.js";
import { canTransitionPaymentRequest } from "../src/transaction-engine/payment-request-state-policy.js";

const statuses = Object.values(PaymentRequestStatus);
const allowed = new Set([
  "CREATED:ROUTING",
  "CREATED:CANCELLED",
  "CREATED:EXPIRED",
  "ROUTING:SENT_TO_TERMINAL",
  "ROUTING:CANCELLED",
  "ROUTING:EXPIRED",
  "ROUTING:UNKNOWN",
  "SENT_TO_TERMINAL:WAITING_FOR_CUSTOMER",
  "SENT_TO_TERMINAL:AUTHORIZING",
  "SENT_TO_TERMINAL:CANCELLED",
  "SENT_TO_TERMINAL:EXPIRED",
  "SENT_TO_TERMINAL:UNKNOWN",
  "WAITING_FOR_CUSTOMER:AUTHORIZING",
  "WAITING_FOR_CUSTOMER:CANCELLED",
  "WAITING_FOR_CUSTOMER:EXPIRED",
  "WAITING_FOR_CUSTOMER:UNKNOWN",
  "AUTHORIZING:PENDING",
  "AUTHORIZING:SUCCEEDED",
  "AUTHORIZING:DECLINED",
  "AUTHORIZING:UNKNOWN",
  "PENDING:SUCCEEDED",
  "PENDING:DECLINED",
  "PENDING:REVERSED",
  "PENDING:UNKNOWN",
  "SUCCEEDED:REVERSED",
  "SUCCEEDED:REFUNDED",
  "SUCCEEDED:PARTIALLY_REFUNDED",
  "PARTIALLY_REFUNDED:REFUNDED",
  "UNKNOWN:PENDING",
  "UNKNOWN:SUCCEEDED",
  "UNKNOWN:DECLINED",
  "UNKNOWN:REVERSED",
]);

void test("PaymentRequest accepts only canonical transitions and resolves UNKNOWN authoritatively", () => {
  for (const from of statuses) {
    for (const to of statuses) {
      assert.equal(canTransitionPaymentRequest(from, to), allowed.has(`${from}:${to}`));
    }
  }
});
