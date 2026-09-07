/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { hasMfaAssurance } from "../src/security/mfa-policy.js";

test("password-only sessions do not satisfy MFA", () => {
  assert.equal(hasMfaAssurance("PASSWORD", new Date()), false);
});

test("an assurance label without verification evidence does not satisfy MFA", () => {
  assert.equal(hasMfaAssurance("MFA", null), false);
  assert.equal(hasMfaAssurance("PHISHING_RESISTANT", null), false);
});

test("future-dated MFA evidence is rejected", () => {
  assert.equal(
    hasMfaAssurance("MFA", new Date("2026-09-08T00:00:00Z"), new Date("2026-09-07T00:00:00Z")),
    false,
  );
});

test("verified MFA and phishing-resistant sessions satisfy MFA", () => {
  const verifiedAt = new Date();
  assert.equal(hasMfaAssurance("MFA", verifiedAt), true);
  assert.equal(hasMfaAssurance("PHISHING_RESISTANT", verifiedAt), true);
});
