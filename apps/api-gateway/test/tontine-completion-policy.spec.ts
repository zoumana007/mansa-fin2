import assert from "node:assert/strict";
import { test } from "node:test";
import { completionMode } from "../src/tontine/tontine-completion.service.js";
import { validateEnvironment } from "../src/config/environment.js";
void test("completion defaults to manual without replacing other governance policies", () => {
  for (const policy of [null, {}, { refundOperations: { mode: "AUTOMATIC" } }])
    assert.equal(completionMode(policy), "MANUAL");
  assert.equal(
    completionMode({ completionOperations: { version: 1, mode: "AUTOMATIC" } }),
    "AUTOMATIC",
  );
});
void test("malformed completion opt-in fails closed", () => {
  for (const policy of [
    [],
    "AUTOMATIC",
    { completionOperations: null },
    { completionOperations: { version: 2, mode: "AUTOMATIC" } },
    { completionOperations: { version: 1, mode: "unknown" } },
  ])
    assert.throws(() => completionMode(policy));
});
const base = {
  DATABASE_URL: "postgresql://localhost/test",
  ACCESS_TOKEN_SECRET: "a".repeat(32),
  TOKEN_HASH_SECRET: "b".repeat(32),
  WEBAUTHN_ORIGIN: "http://localhost",
  WEBAUTHN_RP_ID: "localhost",
};
void test("completion automation is off unless explicitly configured with an actor", () => {
  assert.equal(validateEnvironment(base).TONTINE_COMPLETION_AUTOMATION_ENABLED, undefined);
  assert.throws(() =>
    validateEnvironment({ ...base, TONTINE_COMPLETION_AUTOMATION_ENABLED: "true" }),
  );
  for (const value of [true, "yes", "1", ""])
    assert.throws(() =>
      validateEnvironment({ ...base, TONTINE_COMPLETION_AUTOMATION_ENABLED: value }),
    );
  assert.throws(() =>
    validateEnvironment({ ...base, TONTINE_COMPLETION_AUTOMATION_ACTOR_ID: "not-an-actor" }),
  );
  assert.equal(
    validateEnvironment({
      ...base,
      TONTINE_COMPLETION_AUTOMATION_ENABLED: "true",
      TONTINE_COMPLETION_AUTOMATION_ACTOR_ID: "a3418906-835b-4f05-b652-fab1b781fa01",
    }).TONTINE_COMPLETION_AUTOMATION_ENABLED,
    true,
  );
});
