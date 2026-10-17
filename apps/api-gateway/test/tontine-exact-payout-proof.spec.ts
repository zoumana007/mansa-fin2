import assert from "node:assert/strict";
import { test } from "node:test";
import { calculatePrecisionTontinePayout } from "../src/tontine/tontine-payout-policy.js";
import {
  tontinePayoutLedgerEntries,
  assertTontinePayoutPosting,
} from "../src/tontine/tontine-payout-ledger-entries.js";
import { assertBalanced } from "../src/ledger/ledger-policy.js";
import type { Snapshot } from "../src/tontine/tontine-payout.service.js";

const free = {
  fixedFeeAmount: 0n,
  variableFeeBps: 0,
  minimumFeeAmount: null,
  maximumFeeAmount: null,
  taxBps: 0,
  mansaCommissionBps: 0,
  merchantCommissionBps: 0,
  partnerCommissionBps: 0,
};
const recipients = [0, 1].map((index) => ({
  memberId: `member${String(index)}`,
  userId: `user${String(index)}`,
  walletId: `wallet${String(index)}`,
  accountId: `account${String(index)}`,
  allocationBps: 5000,
}));
const proof = {
  reference: "payout",
  actor: "creator",
  paidAt: new Date("2026-10-17T00:00:00.000Z"),
  countryCode: "ML",
  currencyCode: "XOF",
  environment: "SANDBOX",
};
function fixture(gross = 101n) {
  const snapshot: Snapshot = {
    version: 3,
    evidenceHash: "a".repeat(64),
    pricingRuleId: "pricing",
    pricingVersion: 1,
    amounts: calculatePrecisionTontinePayout(gross, free, recipients),
    feeAccountId: "fee",
    commissionAccountId: null,
    taxAccountId: null,
  };
  const entries = tontinePayoutLedgerEntries(snapshot, "collection");
  const posting = {
    status: "POSTED",
    type: "TONTINE_PAYOUT",
    businessReference: proof.reference,
    createdByUserId: proof.actor,
    effectiveAt: proof.paidAt,
    precisionVersion: 2,
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "SANDBOX",
    entries: entries.map((entry) => ({
      ...entry,
      amount: BigInt(entry.amount),
      status: "POSTED",
      currencyCode: "XOF",
    })),
  };
  return { snapshot, entries, posting };
}

void test("exact distribution posts two halves and validates their persisted precision independently", () => {
  const { snapshot, entries, posting } = fixture();
  assertBalanced(entries, 2);
  assert.deepEqual(
    snapshot.amounts.allocations.map((row) => [row.amount, row.fractionalAtoms]),
    [
      ["50", 5000],
      ["50", 5000],
    ],
  );
  assert.doesNotThrow(() => {
    assertTontinePayoutPosting(snapshot, "collection", posting, proof);
  });
  for (const bad of [
    { ...posting, precisionVersion: 1 },
    {
      ...posting,
      entries: posting.entries.map((row, i) => (i === 1 ? { ...row, fractionalAtoms: 4999 } : row)),
    },
    {
      ...posting,
      entries: posting.entries.map((row, i) =>
        i === 1 ? { ...row, accountId: "redirected" } : row,
      ),
    },
    { ...posting, environment: "PRODUCTION" },
  ])
    assert.throws(() => {
      assertTontinePayoutPosting(snapshot, "collection", bad, proof);
    });
});

void test("a shared payout smaller than one unit per beneficiary retains positive exact rights", () => {
  const { snapshot, entries, posting } = fixture(1n);
  assert.deepEqual(
    snapshot.amounts.allocations.map((row) => [row.amount, row.fractionalAtoms]),
    [
      ["0", 5000],
      ["0", 5000],
    ],
  );
  assertBalanced(entries, 2);
  assert.doesNotThrow(() => {
    assertTontinePayoutPosting(snapshot, "collection", posting, proof);
  });
  const changed = structuredClone(snapshot);
  const firstAllocation = changed.amounts.allocations[0];
  assert.ok(firstAllocation);
  firstAllocation.allocationBps = 4999;
  assert.throws(() => tontinePayoutLedgerEntries(changed, "collection"));
});
