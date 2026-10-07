import assert from "node:assert/strict";
import test from "node:test";
import { replacementParticipationHash } from "../src/tontine/tontine-replacement-participation.js";

function fixture() {
  return [
    {
      share: {
        publicReference: "shared",
        payoutMode: "SHARED",
        holders: [
          {
            memberId: "exiting",
            allocationBps: 2500,
            acceptedAt: new Date("2026-01-01") as Date | null,
          },
          {
            memberId: "coholder",
            allocationBps: 7500,
            acceptedAt: new Date("2026-01-02") as Date | null,
          },
        ],
      },
    },
    {
      share: {
        publicReference: "individual",
        payoutMode: "INDIVIDUAL",
        holders: [
          {
            memberId: "exiting",
            allocationBps: 10000,
            acceptedAt: new Date("2026-01-03") as Date | null,
          },
        ],
      },
    },
  ];
}
void test("fingerprint is stable despite database share and holder ordering", () => {
  const holdings = fixture();
  const original = replacementParticipationHash(holdings);
  assert.match(original ?? "", /^[a-f0-9]{64}$/);
  holdings.reverse();
  holdings.forEach((item) => item.share.holders.reverse());
  assert.equal(replacementParticipationHash(holdings), original);
});
void test("coholder changes, accepted dates and exact allocations alter the fingerprint", () => {
  const holdings = fixture();
  const original = replacementParticipationHash(holdings);
  const shared = holdings[0];
  assert.ok(shared);
  const first = shared.share.holders[0];
  const second = shared.share.holders[1];
  assert.ok(first);
  assert.ok(second);
  first.allocationBps = 5000;
  second.allocationBps = 5000;
  assert.notEqual(replacementParticipationHash(holdings), original);
  first.allocationBps = 2500;
  second.allocationBps = 7500;
  second.memberId = "another";
  assert.notEqual(replacementParticipationHash(holdings), original);
  second.memberId = "coholder";
  second.acceptedAt = new Date("2026-01-04");
  assert.notEqual(replacementParticipationHash(holdings), original);
});
void test("duplicate parts or holders cannot be fingerprinted", () => {
  const holdings = fixture();
  const shared = holdings[0];
  assert.ok(shared);
  assert.equal(replacementParticipationHash([...holdings, shared]), null);
  const holder = shared.share.holders[0];
  assert.ok(holder);
  shared.share.holders.push(holder);
  assert.equal(replacementParticipationHash(holdings), null);
});
void test("invalid percentages, incomplete consent and invalid modes fail closed", () => {
  for (const value of [0, -1, 1.5, 10001, NaN]) {
    const holdings = fixture();
    const holder = holdings[0]?.share.holders[0];
    assert.ok(holder);
    holder.allocationBps = value;
    assert.equal(replacementParticipationHash(holdings), null);
  }
  const holdings = fixture();
  const shared = holdings[0];
  assert.ok(shared);
  const holder = shared.share.holders[0];
  assert.ok(holder);
  holder.acceptedAt = null;
  assert.equal(replacementParticipationHash(holdings), null);
  holder.acceptedAt = new Date("2026-01-01");
  shared.share.payoutMode = "WRONG";
  assert.equal(replacementParticipationHash(holdings), null);
});
void test("legacy membership without parts produces a stable empty fingerprint", () => {
  assert.equal(replacementParticipationHash([]), replacementParticipationHash([]));
});
