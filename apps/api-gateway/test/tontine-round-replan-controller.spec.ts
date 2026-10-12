import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { TontineRoundReplanController } from "../src/tontine/tontine-round-replan.controller.js";
import {
  AUTHENTICATED_ONLY_KEY,
  MFA_REQUIRED_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from "../src/security/access.decorators.js";
void test("round replans require MFA; Control needs compliance permission but member vote uses scoped ownership", () => {
  assert.equal(
    Reflect.getMetadata(AUTHENTICATED_ONLY_KEY, TontineRoundReplanController) as unknown,
    true,
  );
  assert.equal(
    Reflect.getMetadata(MFA_REQUIRED_KEY, TontineRoundReplanController) as unknown,
    true,
  );
  for (const method of ["preview", "read", "propose", "vote"] as const) {
    const handler: unknown = Object.getOwnPropertyDescriptor(
      TontineRoundReplanController.prototype,
      method,
    )?.value;
    assert.ok(typeof handler === "function");
    assert.deepEqual(
      Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, handler) as unknown,
      method === "vote" ? undefined : ["tontine.compliance.review"],
    );
  }
  const service = readFileSync(
    new URL("../src/tontine/tontine.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    service,
    /\["REFUND_FUND_RELEASE", "REFUND_ROUND_REPLAN"\]\.includes\(decision.type\)/,
  );
});
