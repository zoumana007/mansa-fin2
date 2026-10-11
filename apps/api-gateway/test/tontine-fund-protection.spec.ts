import assert from "node:assert/strict";
import test from "node:test";
import { assessTontineFundProtection } from "../src/tontine/tontine-fund-protection.js";

const source = {
  roundNumber: 1,
  payoutStatus: "NOT_READY",
  confirmedGrossAmount: 10_000n,
  expectedGrossAmount: 20_000n,
};
void test("all collected commitments stay protected including cancelled, failed and partially paid rounds", () => {
  for (const payoutStatus of [
    "NOT_READY",
    "READY",
    "APPROVED",
    "BLOCKED",
    "CANCELLED",
    "FAILED",
    "PARTIALLY_PAID",
    "REVERSED",
  ]) {
    const result = assessTontineFundProtection(10_000n, [{ ...source, payoutStatus }], 1, 6_000n);
    assert.equal(result.accountingBalance, "10000");
    assert.equal(result.committedToRounds, "10000");
    assert.equal(result.releaseAuthorized, false);
    assert.equal(result.authorizedReleasedAmount, null);
    assert.ok(result.blockers.includes("FUND_RELEASE_AUTHORIZATION_REQUIRED"));
  }
});
void test("money from another round or unattributed credits cannot fund an already paid source", () => {
  const result = assessTontineFundProtection(
    25_000n,
    [
      { ...source, payoutStatus: "PAID" },
      { ...source, roundNumber: 2 },
    ],
    1,
    6_000n,
  );
  assert.equal(result.committedToRounds, "10000");
  assert.equal(result.unattributedBalance, "15000");
  assert.ok(result.blockers.includes("SOURCE_ROUND_ALREADY_PAID"));
  assert.equal(result.releaseAuthorized, false);
});
void test("liquidity shortfall remains explicit without inventing a positive available balance", () => {
  const result = assessTontineFundProtection(2_000n, [source], 1, 6_000n);
  assert.equal(result.fundingShortfall, "8000");
  assert.equal(result.unattributedBalance, "0");
  assert.ok(result.blockers.includes("COLLECTION_FUNDING_SHORTFALL"));
});
void test("invalid, truncated or contradictory evidence is refused and large values retain exact precision", () => {
  for (const rounds of [
    [],
    [source, source],
    [{ ...source, payoutStatus: "UNKNOWN" }],
    [{ ...source, confirmedGrossAmount: 30_000n }],
  ])
    assert.throws(() => assessTontineFundProtection(10_000n, rounds, 1, 6_000n));
  assert.throws(() => assessTontineFundProtection(-1n, [source], 1, 1n));
  assert.throws(() => assessTontineFundProtection(10_000n, [source], 3, 1n));
  assert.throws(() => assessTontineFundProtection(10_000n, [source], 1, 11_000n));
  const huge = 9_000_000_000_000_000_001n;
  assert.equal(
    assessTontineFundProtection(
      huge,
      [{ ...source, confirmedGrossAmount: huge, expectedGrossAmount: huge }],
      1,
      1n,
    ).committedToRounds,
    huge.toString(),
  );
});
