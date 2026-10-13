import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { TontineReducedPayoutController } from "../src/tontine/tontine-reduced-payout.controller.js";
import {
  AUTHENTICATED_ONLY_KEY,
  MFA_REQUIRED_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from "../src/security/access.decorators.js";
void test("reduced preparation endpoints require MFA, scoped review privileges and expose no execution route", () => {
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
  assert.equal(
    Object.getOwnPropertyDescriptor(TontineReducedPayoutController.prototype, "execute"),
    undefined,
  );
});
