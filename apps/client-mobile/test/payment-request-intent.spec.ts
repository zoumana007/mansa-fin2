import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPaymentRequestIntent,
  parsePaymentRequestIntent,
} from "../src/api/payment-request-intent";
import type { ClientPaymentRequest } from "../src/api/transfers";

const reference = `cpr_${"a".repeat(32)}`;
const item: ClientPaymentRequest = {
  id: "request",
  publicReference: reference,
  recipientHandle: null,
  amount: null,
  currencyCode: "XOF",
  reason: null,
  reference: null,
  expiresAt: "2026-12-01T00:00:00Z",
  status: "ACTIVE",
  createdAt: "2026-11-24T00:00:00Z",
  audience: "RECEIVED",
};
const quote = {
  publicReference: reference,
  amount: "9007199254740993",
  feeAmount: "10",
  taxAmount: "2",
  totalDebit: "9007199254741005",
  currencyCode: "XOF",
  pricingRuleId: "11111111-1111-4111-8111-111111111111",
};

void test("recovery preserves the displayed amount, exact total and original key", () => {
  const result = buildPaymentRequestIntent(item, quote, "wallet-a", "client-payment-request-key");
  const stored = JSON.stringify({ version: 1, ...result });
  assert.deepEqual(parsePaymentRequestIntent(stored, "wallet-a"), result);
  assert.throws(() => parsePaymentRequestIntent(stored, "wallet-b"));
  assert.equal(result.command.expectedTotalDebit, quote.totalDebit);
  assert.equal(result.command.amount, quote.amount);
});

void test("a different request, incompatible amount, price or direction cannot authorize payment", () => {
  assert.throws(() =>
    buildPaymentRequestIntent({ ...item, audience: "SENT" }, quote, "wallet", "key"),
  );
  assert.throws(() => buildPaymentRequestIntent({ ...item, amount: "8" }, quote, "wallet", "key"));
  assert.throws(() =>
    buildPaymentRequestIntent(item, { ...quote, publicReference: "different" }, "wallet", "key"),
  );
  assert.throws(() =>
    buildPaymentRequestIntent(item, { ...quote, totalDebit: "9007199254741004" }, "wallet", "key"),
  );
});
