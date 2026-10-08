import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateTontinePayout,
  payoutSnapshotHash,
} from "../src/tontine/tontine-payout-policy.js";

const rule = {
  fixedFeeAmount: 400n,
  variableFeeBps: 0,
  minimumFeeAmount: null,
  maximumFeeAmount: null,
  taxBps: 1_000,
  mansaCommissionBps: 2_500,
  merchantCommissionBps: 0,
  partnerCommissionBps: 0,
};
const recipients = [
  { memberId: "a", userId: "ua", walletId: "wa", accountId: "la", allocationBps: 7_500 },
  { memberId: "b", userId: "ub", walletId: "wb", accountId: "lb", allocationBps: 2_500 },
];
void test("distribution deducts configured fees and taxes once and preserves each shared allocation", () => {
  const result = calculateTontinePayout(20_000n, rule, recipients);
  assert.equal(result.fee, "400");
  assert.equal(result.tax, "40");
  assert.equal(result.commission, "100");
  assert.equal(result.net, "19560");
  assert.deepEqual(
    result.allocations.map((item) => item.amount),
    ["14670", "4890"],
  );
  assert.equal(BigInt(result.net) + BigInt(result.fee) + BigInt(result.tax), BigInt(result.gross));
});
void test("zero pricing is explicit and very large amounts retain exact integer precision", () => {
  const zero = { ...rule, fixedFeeAmount: 0n, taxBps: 0 };
  const result = calculateTontinePayout(9_007_199_254_740_996n, zero, recipients);
  assert.equal(result.fee, "0");
  assert.equal(
    result.allocations.reduce((sum, item) => sum + BigInt(item.amount), 0n),
    9_007_199_254_740_996n,
  );
});
void test("invalid pricing, consumed gross and unrepresentable allocations fail instead of rounding", () => {
  assert.throws(() => calculateTontinePayout(100n, rule, recipients), /consume/);
  assert.throws(() => calculateTontinePayout(20_001n, rule, recipients), /exactly/);
  assert.throws(
    () => calculateTontinePayout(20_000n, { ...rule, taxBps: -1 }, recipients),
    /Invalid/,
  );
  assert.throws(
    () => calculateTontinePayout(20_000n, { ...rule, partnerCommissionBps: 10_000 }, recipients),
    /commission/,
  );
  assert.throws(
    () =>
      calculateTontinePayout(
        20_000n,
        rule,
        [recipients[0], recipients[0]].filter(
          (item): item is (typeof recipients)[number] => item !== undefined,
        ),
      ),
    /recipients/,
  );
});
void test("snapshot fingerprints survive JSONB key reordering but detect amount changes", () => {
  assert.equal(
    payoutSnapshotHash({ a: 1, b: { c: 2, d: 3 } }),
    payoutSnapshotHash({ b: { d: 3, c: 2 }, a: 1 }),
  );
  assert.notEqual(payoutSnapshotHash({ amount: "1" }), payoutSnapshotHash({ amount: "2" }));
});
