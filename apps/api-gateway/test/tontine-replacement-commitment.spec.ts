import assert from "node:assert/strict";
import test from "node:test";
import {
  replacementCommitmentHash,
  type ReplacementCommitment,
} from "../src/tontine/tontine-replacement-commitment.js";

const scope = {
  tontineReference: "group",
  decisionReference: "decision",
  candidateUserId: "candidate",
  termsVersion: "v1",
  currencyCode: "XOF",
};
const preview = (): ReplacementCommitment => ({
  benefits: [
    {
      roundNumber: 4,
      dueAt: new Date("2099-03-01"),
      opensAt: new Date("2099-02-01"),
      expectedGrossAmount: 40000n,
      allocationBps: 2500,
      shareReference: "s2",
    },
  ],
  shares: [
    { publicReference: "s2", shareNumber: 2, payoutMode: "SHARED", allocationBps: 2500 },
    { publicReference: "s1", shareNumber: 1, payoutMode: "INDIVIDUAL", allocationBps: 10000 },
  ],
  obligations: [
    {
      publicReference: "o2",
      roundNumber: 2,
      amountBase: 9007199254740993000n,
      amountDue: 9007199254740993001n,
      dueAt: new Date("2099-02-01"),
    },
    {
      publicReference: "o1",
      roundNumber: 1,
      amountBase: 2500n,
      amountDue: 2500n,
      dueAt: new Date("2099-01-01"),
    },
  ],
});
void test("commitment fingerprint is independent of database and JSON key ordering", () => {
  const a = preview();
  const hash = replacementCommitmentHash(scope, a);
  a.shares.reverse();
  a.obligations.reverse();
  assert.equal(replacementCommitmentHash(scope, a), hash);
  assert.equal(
    replacementCommitmentHash(
      {
        currencyCode: scope.currencyCode,
        termsVersion: scope.termsVersion,
        candidateUserId: scope.candidateUserId,
        decisionReference: scope.decisionReference,
        tontineReference: scope.tontineReference,
      },
      a,
    ),
    hash,
  );
  assert.match(hash, /^[a-f0-9]{64}$/);
});
void test("one minor unit, schedule, round, part percentage or candidate scope changes invalidate consent", () => {
  const hash = replacementCommitmentHash(scope, preview());
  const changedBenefit = preview();
  assert.ok(changedBenefit.benefits?.[0]);
  changedBenefit.benefits[0].expectedGrossAmount++;
  assert.notEqual(replacementCommitmentHash(scope, changedBenefit), hash);
  for (const change of [
    (p: ReplacementCommitment) => {
      const item = p.obligations[0];
      assert.ok(item);
      item.amountDue += 1n;
    },
    (p: ReplacementCommitment) => {
      const item = p.obligations[0];
      assert.ok(item);
      item.dueAt = new Date("2099-02-02");
    },
    (p: ReplacementCommitment) => {
      const item = p.obligations[0];
      assert.ok(item);
      item.roundNumber++;
    },
    (p: ReplacementCommitment) => {
      const item = p.shares[0];
      assert.ok(item);
      item.allocationBps++;
    },
    (p: ReplacementCommitment) => {
      p.obligations.pop();
    },
  ]) {
    const changed = preview();
    change(changed);
    assert.notEqual(replacementCommitmentHash(scope, changed), hash);
  }
  for (const key of Object.keys(scope) as (keyof typeof scope)[])
    assert.notEqual(replacementCommitmentHash({ ...scope, [key]: "different" }, preview()), hash);
});
