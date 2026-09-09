import assert from "node:assert/strict";
import test from "node:test";
import { decideP2pLimit } from "../src/transfer/p2p-limit-policy.js";

const rule = {
  minimumAmount: 100n,
  maximumAmount: 10_000n,
  minimumKycLevel: "LEVEL_2",
};

void test("P2P limits allow an amount and KYC level covered by the active rule", () => {
  assert.equal(decideP2pLimit({ amount: 1_000n, kycLevel: "LEVEL_2", rule }), "ALLOW");
  assert.equal(decideP2pLimit({ amount: 1_000n, kycLevel: "LEVEL_3", rule }), "ALLOW");
});

void test("P2P limits reject amounts outside the configured range", () => {
  assert.equal(decideP2pLimit({ amount: 99n, kycLevel: "LEVEL_3", rule }), "REJECT");
  assert.equal(decideP2pLimit({ amount: 10_001n, kycLevel: "LEVEL_3", rule }), "REJECT");
});

void test("P2P limits place insufficient KYC under review without silently allowing it", () => {
  assert.equal(
    decideP2pLimit({ amount: 1_000n, kycLevel: "LEVEL_1", rule }),
    "UNDER_REVIEW",
  );
  assert.equal(
    decideP2pLimit({ amount: 1_000n, kycLevel: "UNKNOWN", rule }),
    "UNDER_REVIEW",
  );
});
