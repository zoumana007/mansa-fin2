import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { TontineReducedPayoutController } from "../src/tontine/tontine-reduced-payout.controller.js";
import {
  AUTHENTICATED_ONLY_KEY,
  MFA_REQUIRED_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from "../src/security/access.decorators.js";
void test("reduced endpoints require MFA, separate reviews and a dedicated settlement privilege", () => {
  assert.equal(
    Reflect.getMetadata(AUTHENTICATED_ONLY_KEY, TontineReducedPayoutController) as unknown,
    true,
  );
  assert.equal(
    Reflect.getMetadata(MFA_REQUIRED_KEY, TontineReducedPayoutController) as unknown,
    true,
  );
  for (const [method, permission] of Object.entries({
    prepare: "tontine.compliance.review",
    readForDecision: "tontine.compliance.review",
    complianceRead: "tontine.compliance.review",
    complianceReview: "tontine.compliance.review",
    fraudRead: "tontine.fraud.review",
    fraudReview: "tontine.fraud.review",
    execute: "tontine.payout.reduced.execute",
    executionRead: "tontine.payout.reduced.execute",
  })) {
    const handler: unknown = Object.getOwnPropertyDescriptor(
      TontineReducedPayoutController.prototype,
      method,
    )?.value;
    assert.ok(typeof handler === "function");
    assert.deepEqual(Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, handler) as unknown, [
      permission,
    ]);
  }
});
