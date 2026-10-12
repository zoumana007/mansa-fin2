import assert from "node:assert/strict";
import test from "node:test";
import { calculateAutomaticTontineRefund } from "../src/tontine/tontine-refund-formula.js";
const evidence = {
  principal: 10000n,
  paidPrincipal: 2000n,
  pendingPrincipal: 3000n,
  originalPaymentVerified: true,
  hasReceivedTurn: false,
  unresolvedDisputes: 0,
  successionOrIncident: false,
};
void test("approved automatic formula uses remaining principal only, without floats or execution", () => {
  const quote = calculateAutomaticTontineRefund(evidence);
  assert.equal(quote.amount, "5000");
  assert.equal(quote.refundedFees, "0");
  assert.equal(quote.refundedTaxes, "0");
  assert.equal(quote.executionAuthorized, false);
  assert.equal(
    calculateAutomaticTontineRefund({ ...evidence, principal: 999999999999999999n }).amount,
    "999999999999994999",
  );
  assert.equal(
    calculateAutomaticTontineRefund({ ...evidence, paidPrincipal: 7000n }).eligible,
    false,
  );
});
void test("received tours, disputes, succession and unverified payments remain manual", () => {
  for (const change of [
    { hasReceivedTurn: true },
    { unresolvedDisputes: 1 },
    { successionOrIncident: true },
    { originalPaymentVerified: false },
  ]) {
    const quote = calculateAutomaticTontineRefund({ ...evidence, ...change });
    assert.equal(quote.eligible, false);
    assert.equal(quote.amount, null);
    assert.equal(quote.manualReasons.length, 1);
  }
});
void test("overcommitted, negative and invalid evidence fails closed", () => {
  for (const change of [
    { paidPrincipal: 9000n },
    { principal: 0n },
    { pendingPrincipal: -1n },
    { unresolvedDisputes: NaN },
  ])
    assert.throws(() => calculateAutomaticTontineRefund({ ...evidence, ...change }));
});
