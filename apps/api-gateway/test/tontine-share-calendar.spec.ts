import assert from "node:assert/strict";
import test from "node:test";
import { calculateTontineShareCalendar } from "../src/tontine/tontine.service.js";

void test("the share calendar aggregates multiple parts and shared-part percentages exactly", () => {
  const plan = calculateTontineShareCalendar(10_000n, [
    { publicReference: "share-1", holders: [{ memberId: "amina", allocationBps: 10_000 }] },
    {
      publicReference: "share-2",
      holders: [
        { memberId: "amina", allocationBps: 5_000 },
        { memberId: "fatou", allocationBps: 5_000 },
      ],
    },
  ]);
  assert.equal(plan.grossAmountPerRound, 20_000n);
  assert.deepEqual(plan.contributionByMember, [
    { memberId: "amina", amountBase: 15_000n },
    { memberId: "fatou", amountBase: 5_000n },
  ]);
});

void test("the share calendar refuses a fractional currency allocation", () => {
  assert.throws(
    () =>
      calculateTontineShareCalendar(101n, [
        {
          publicReference: "share-1",
          holders: [
            { memberId: "amina", allocationBps: 5_000 },
            { memberId: "fatou", allocationBps: 5_000 },
          ],
        },
      ]),
    /cannot be represented exactly/,
  );
});

void test("invalid or duplicated shares and holders cannot inflate the calendar", () => {
  const share = {
    publicReference: "share",
    holders: [{ memberId: "amina", allocationBps: 10_000 }],
  };
  assert.throws(
    () => calculateTontineShareCalendar(10_000n, [share, share]),
    /calendar is invalid/,
  );
  assert.throws(
    () =>
      calculateTontineShareCalendar(10_000n, [
        {
          ...share,
          holders: [
            { memberId: "amina", allocationBps: 5_000 },
            { memberId: "amina", allocationBps: 5_000 },
          ],
        },
      ]),
    /holders are invalid/,
  );
  assert.throws(
    () =>
      calculateTontineShareCalendar(10_000n, [
        { ...share, holders: [{ memberId: "amina", allocationBps: 10_000.5 }] },
      ]),
    /holders are invalid/,
  );
  assert.throws(() => calculateTontineShareCalendar(0n, [share]), /calendar is invalid/);
});
