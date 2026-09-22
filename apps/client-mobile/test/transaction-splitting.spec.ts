import assert from "node:assert/strict";
import test from "node:test";
import {
  computePercentageAllocation,
  splitByAmount,
  splitByPercentage,
  splitDeliveryMode,
  splitEqual,
  type SplitParticipant,
} from "../src/utils/transaction-splitting";

const participants: SplitParticipant[] = [
  { id: "awa", displayName: "Awa", isMansaUser: true },
  { id: "moussa", displayName: "Moussa", isMansaUser: false },
  { id: "fatou", displayName: "Fatou", isMansaUser: true },
];

void test("equal split preserves every minor unit", () => {
  const result = splitEqual(10_001n, participants);
  assert.deepEqual(
    result.allocations.map((allocation) => allocation.amountMinor),
    [3_334n, 3_334n, 3_333n],
  );
  assert.equal(result.remainderMinor, 0n);
});

void test("custom amount split reports unallocated remainder and rejects overflow", () => {
  const result = splitByAmount(10_000n, participants, {
    awa: 4_000n,
    moussa: 2_500n,
  });
  assert.equal(result.remainderMinor, 3_500n);
  assert.throws(
    () => splitByAmount(10_000n, participants, { awa: 8_000n, moussa: 4_000n }),
    /dépasse/,
  );
});

void test("percentage split is deterministic and never exceeds 100 percent", () => {
  const result = splitByPercentage(20_000n, participants, {
    awa: 50,
    moussa: 25,
    fatou: 25,
  });
  assert.deepEqual(
    result.allocations.map((allocation) => allocation.amountMinor),
    [10_000n, 5_000n, 5_000n],
  );
  assert.equal(result.remainderMinor, 0n);
  assert.throws(() => splitByPercentage(20_000n, participants, { awa: 70, moussa: 40 }), /100 %/);
});

void test("percentage allocation uses percentage math for the displayed remainder", () => {
  assert.equal(
    computePercentageAllocation(10_000n, participants, { awa: 50, moussa: 50, fatou: 0 }),
    10_000n,
  );
  assert.equal(
    computePercentageAllocation(10_000n, participants, { awa: 50, moussa: 30, fatou: 0 }),
    8_000n,
  );
});

void test("non-MANSA recipients are routed to payment link or QR", () => {
  const [mansaParticipant, externalParticipant] = participants;
  assert.ok(mansaParticipant);
  assert.ok(externalParticipant);
  assert.equal(splitDeliveryMode(mansaParticipant), "MANSA_REQUEST");
  assert.equal(splitDeliveryMode(externalParticipant), "PAYMENT_LINK_QR");
});
