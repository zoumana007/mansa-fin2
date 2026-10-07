import assert from "node:assert/strict";
import test from "node:test";
import { planReplacementTransfer } from "../src/tontine/tontine-replacement-transfer.js";

function fixture() {
  return {
    exitingMemberId: "old",
    candidateMemberId: "new",
    receivedTurnAt: null as Date | null,
    exitingRole: "MEMBER",
    ledgerVerified: true,
    now: new Date("2026-01-01"),
    contributions: [
      {
        id: "past",
        status: "CONFIRMED",
        dueAt: new Date("2025-01-01"),
        round: { opensAt: new Date("2025-01-01") },
        ledgerTransactionId: "ledger",
        confirmedAt: new Date("2025-01-01"),
        idempotencyKey: "past",
        sourceWalletId: "wallet",
        paymentIntentReference: null,
        pricingSnapshot: {},
      },
      {
        id: "future",
        status: "EXPECTED",
        dueAt: new Date("2099-02-01"),
        round: { opensAt: new Date("2099-01-01") },
        ledgerTransactionId: null,
        confirmedAt: null,
        idempotencyKey: null,
        sourceWalletId: null,
        paymentIntentReference: null,
        pricingSnapshot: null,
      },
    ],
    rounds: [
      {
        id: "round",
        opensAt: new Date("2099-01-01"),
        payoutStatus: "NOT_READY",
        confirmedGrossAmount: 0n,
        beneficiaryMemberId: "old" as string | null,
        beneficiaryParticipationShareId: null as string | null,
        beneficiaryAllocationSnapshot: null as unknown,
        contributions: [{ status: "EXPECTED", ledgerTransactionId: null, idempotencyKey: null }],
      },
    ],
  };
}
void test("only future unopened contributions and beneficiary position enter the transfer plan", () => {
  const f = fixture();
  const result = planReplacementTransfer(f);
  assert.equal(result.executable, true);
  assert.deepEqual(result.contributionIds, ["future"]);
  assert.deepEqual(result.rounds, [
    { id: "round", beneficiaryMemberId: "new", beneficiaryAllocationSnapshot: null },
  ]);
  assert.equal(f.contributions[0]?.id, "past");
  assert.equal(f.rounds[0]?.beneficiaryMemberId, "old");
});
void test("shared allocation preserves each exact coholder percentage", () => {
  const f = fixture();
  const round = f.rounds[0];
  assert.ok(round);
  round.beneficiaryMemberId = null;
  round.beneficiaryParticipationShareId = "share";
  round.beneficiaryAllocationSnapshot = [
    { memberId: "old", allocationBps: 2500 },
    { memberId: "coholder", allocationBps: 7500 },
  ];
  const result = planReplacementTransfer(f);
  assert.equal(result.executable, true);
  assert.deepEqual(result.rounds[0]?.beneficiaryAllocationSnapshot, [
    { memberId: "new", allocationBps: 2500 },
    { memberId: "coholder", allocationBps: 7500 },
  ]);
});
void test("past obligations require confirmation and valid ledger evidence", () => {
  const f = fixture();
  const past = f.contributions[0];
  assert.ok(past);
  past.status = "LATE";
  assert.equal(planReplacementTransfer(f).executable, false);
  past.status = "CONFIRMED";
  f.ledgerVerified = false;
  assert.equal(planReplacementTransfer(f).executable, false);
});
void test("received benefits, refunds, future prepayments and creator succession require manual review", () => {
  const f = fixture();
  f.receivedTurnAt = new Date("2025-01-01");
  assert.equal(planReplacementTransfer(f).manualReviewRequired, true);
  f.receivedTurnAt = null;
  f.exitingRole = "CREATOR";
  assert.equal(planReplacementTransfer(f).manualReviewRequired, true);
  f.exitingRole = "MEMBER";
  const future = f.contributions[1];
  assert.ok(future);
  for (const status of [
    "INITIATED",
    "CONFIRMED",
    "REFUND_PENDING",
    "REFUNDED",
    "REVERSED",
    "CHARGEBACK",
  ]) {
    future.status = status;
    const result = planReplacementTransfer(f);
    assert.equal(result.manualReviewRequired, true);
    assert.equal(result.executable, false);
  }
});
void test("an opened turn or a coholder's initiated contribution cannot be changed", () => {
  const f = fixture();
  const round = f.rounds[0];
  assert.ok(round);
  round.opensAt = f.now;
  assert.equal(planReplacementTransfer(f).executable, false);
  round.opensAt = new Date("2099-01-01");
  const contribution = round.contributions[0];
  assert.ok(contribution);
  contribution.status = "INITIATED";
  assert.equal(planReplacementTransfer(f).manualReviewRequired, true);
});
void test("duplicate, fractional and mismatched shared allocations block transfer", () => {
  for (const allocations of [
    [{ memberId: "old", allocationBps: 9999 }],
    [
      { memberId: "old", allocationBps: 5000 },
      { memberId: "old", allocationBps: 5000 },
    ],
    [{ memberId: "other", allocationBps: 10000 }],
    [{ memberId: "old", allocationBps: 0.5 }],
  ]) {
    const f = fixture();
    const round = f.rounds[0];
    assert.ok(round);
    round.beneficiaryMemberId = null;
    round.beneficiaryParticipationShareId = "share";
    round.beneficiaryAllocationSnapshot = allocations;
    assert.equal(planReplacementTransfer(f).executable, false);
  }
});
