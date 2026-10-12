import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { TontineDeferredRoundController } from "../src/tontine/tontine-deferred-round.controller.js";
import {
  AUTHENTICATED_ONLY_KEY,
  MFA_REQUIRED_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from "../src/security/access.decorators.js";
void test("deferred round endpoints require MFA and exact separate review/application privileges", () => {
  assert.equal(
    Reflect.getMetadata(AUTHENTICATED_ONLY_KEY, TontineDeferredRoundController) as unknown,
    true,
  );
  assert.equal(
    Reflect.getMetadata(MFA_REQUIRED_KEY, TontineDeferredRoundController) as unknown,
    true,
  );
  const expected = {
    prepare: "tontine.compliance.review",
    readForDecision: "tontine.compliance.review",
    complianceRead: "tontine.compliance.review",
    complianceReview: "tontine.compliance.review",
    fraudRead: "tontine.fraud.review",
    fraudReview: "tontine.fraud.review",
    executionRead: "tontine.round.replan.apply",
    apply: "tontine.round.replan.apply",
  };
  for (const [method, permission] of Object.entries(expected)) {
    const handler: unknown = Object.getOwnPropertyDescriptor(
      TontineDeferredRoundController.prototype,
      method,
    )?.value;
    assert.ok(typeof handler === "function");
    assert.deepEqual(Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, handler) as unknown, [
      permission,
    ]);
  }
});
