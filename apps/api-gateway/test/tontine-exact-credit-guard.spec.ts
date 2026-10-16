import assert from "node:assert/strict";
import test from "node:test";
import { requireExactTontineCredits } from "../src/tontine/tontine-exact-credit-guard.js";

void test("101 split equally never becomes 51/50 or 50/51 in new money movements", () => {
  for (const credits of [
    ["51", "50"],
    ["50", "51"],
  ]) {
    assert.throws(() => {
      requireExactTontineCredits({
        net: "101",
        allocations: credits.map((amount) => ({ amount, allocationBps: 5000 })),
      });
    }, /Ledger precision/);
  }
});
void test("exact proportions continue to work without allocating another member's residual", () => {
  assert.doesNotThrow(() => {
    requireExactTontineCredits({
      net: "100",
      allocations: [
        { amount: "50", allocationBps: 5000 },
        { amount: "50", allocationBps: 5000 },
      ],
    });
  });
  assert.doesNotThrow(() => {
    requireExactTontineCredits({
      net: "14560",
      allocations: [
        { amount: "10920", allocationBps: 7500 },
        { amount: "3640", allocationBps: 2500 },
      ],
    });
  });
  assert.throws(() => {
    requireExactTontineCredits({
      net: "100",
      allocations: [
        { amount: "51", allocationBps: 5000 },
        { amount: "49", allocationBps: 5000 },
      ],
    });
  });
});
