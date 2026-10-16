import assert from "node:assert/strict";
import test from "node:test";
import { allocateTontineNet } from "../src/tontine/tontine-allocation.js";
import { parseTontineReceipt } from "../src/tontine/tontine-receipt-pdf.js";

void test("largest remainders allocate every minor unit without changing beneficiary order", () => {
  assert.deepEqual(allocateTontineNet(9560n, [3333, 3333, 3334], true), ["3187", "3186", "3187"]);
  assert.deepEqual(allocateTontineNet(10n, [2500, 2500, 2500, 2500], true), ["3", "3", "2", "2"]);
  assert.deepEqual(allocateTontineNet(11n, [2000, 3000, 5000], true), ["2", "3", "6"]);
  assert.deepEqual(allocateTontineNet(11n, [5000, 3000, 2000], true), ["6", "3", "2"]);
});
void test("legacy exact policy and insufficient positive credits remain fail closed", () => {
  assert.throws(() => allocateTontineNet(9560n, [3333, 3333, 3334], false), /exactly/);
  assert.throws(() => allocateTontineNet(1n, [5000, 5000], true), /insufficient/);
  for (const shares of [[], [5000], [0, 10000], [-1, 10001], [5000.5, 4999.5]])
    assert.throws(() => allocateTontineNet(100n, shares, true));
});
void test("rounding is deterministic and conserves BIGINT amounts above Number precision", () => {
  for (const net of [10n, 101n, 9560n, 9007199254740993n, 9223372036854775807n]) {
    const credits = allocateTontineNet(net, [3333, 3333, 3334], true);
    assert.equal(
      credits.reduce((sum, value) => sum + BigInt(value), 0n),
      net,
    );
    assert.deepEqual(allocateTontineNet(net, [3333, 3333, 3334], true), credits);
    for (const [i, bps] of [3333, 3333, 3334].entries()) {
      const base = (net * BigInt(bps)) / 10000n;
      const credit = credits[i];
      assert.ok(credit !== undefined);
      assert.ok(BigInt(credit) === base || BigInt(credit) === base + 1n);
    }
  }
});
void test("versioned receipts verify ordered allocation proof and refuse tampered or legacy rounding", () => {
  const receipt = {
    payoutReference: "tnpay_test",
    tontineReference: "tnt_test",
    roundNumber: 1,
    grossAmount: "10000",
    feeAmount: "400",
    taxAmount: "40",
    netAmount: "9560",
    allocationBps: 3334,
    amountReceived: "3187",
    ledgerTransactionId: "ledger-test",
    paidAt: "2026-10-16T12:00:00.000Z",
    allocationPolicy: "LARGEST_REMAINDER_V1",
    allocationShares: [3333, 3333, 3334],
    allocationIndex: 2,
  };
  assert.equal(parseTontineReceipt(receipt).amountReceived, "3187");
  for (const patch of [
    { amountReceived: "3188" },
    { allocationIndex: 1 },
    { allocationShares: [3333, 3333, 3333] },
    { allocationPolicy: "UNKNOWN" },
    { allocationPolicy: undefined },
    { allocationIndex: 99 },
  ])
    assert.throws(() => parseTontineReceipt({ ...receipt, ...patch }));
});
