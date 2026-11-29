import assert from "node:assert/strict";
import test from "node:test";
import { parseRequestConfirmation } from "../src/api/payment-request-confirmation";

void test("request confirmation preserves the paid amount for free-amount requests", () => {
  const proof = {
    paymentReference: "pay_0123456789abcdef0123456789abcdef",
    amount: "9007199254740993",
    feesAndTaxes: "7",
    totalDebit: "9007199254741000",
    currencyCode: "XOF",
    completedAt: "2026-11-01T10:00:00.000Z",
  };
  assert.deepEqual(parseRequestConfirmation(proof, "XOF"), proof);
  assert.equal(parseRequestConfirmation({ ...proof, totalDebit: "9007199254740999" }, "XOF"), null);
  assert.equal(parseRequestConfirmation({ ...proof, paymentReference: "cpr_wrong" }, "XOF"), null);
  assert.equal(parseRequestConfirmation(proof, "EUR"), null);
});
