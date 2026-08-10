import assert from "node:assert/strict";
import test from "node:test";
import { canTransitionMerchant } from "../src/merchant/merchant-policy.js";

void test("merchant activation and suspension follow controlled transitions", () => {
  assert.equal(canTransitionMerchant("PENDING_APPROVAL", "ACTIVE"), true);
  assert.equal(canTransitionMerchant("ACTIVE", "SUSPENDED"), true);
  assert.equal(canTransitionMerchant("SUSPENDED", "ACTIVE"), true);
});
void test("closed merchant status is terminal", () => {
  assert.equal(canTransitionMerchant("CLOSED", "ACTIVE"), false);
});
