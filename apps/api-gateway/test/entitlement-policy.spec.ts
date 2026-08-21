/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { hasActiveEntitlements } from "../src/security/entitlement-policy.js";

const now = new Date("2026-08-21T12:00:00.000Z");
const activeGrant = {
  code: "agent.access",
  countryCode: "ML",
  environment: "production",
  validFrom: new Date("2026-08-20T12:00:00.000Z"),
  expiresAt: null,
  revokedAt: null,
};
const scope = { countryCode: "ML", environment: "production" };

test("Agent access accepts only a current grant in the Agent scope", () => {
  assert.equal(hasActiveEntitlements([activeGrant], ["agent.access"], scope, now), true);
  assert.equal(
    hasActiveEntitlements([{ ...activeGrant, countryCode: "SN" }], ["agent.access"], scope, now),
    false,
  );
  assert.equal(
    hasActiveEntitlements(
      [{ ...activeGrant, environment: "sandbox" }],
      ["agent.access"],
      scope,
      now,
    ),
    false,
  );
});

test("Agent access rejects absent, expired, revoked and future grants", () => {
  assert.equal(hasActiveEntitlements([], ["agent.access"], scope, now), false);
  assert.equal(
    hasActiveEntitlements(
      [{ ...activeGrant, expiresAt: new Date("2026-08-21T11:59:59.000Z") }],
      ["agent.access"],
      scope,
      now,
    ),
    false,
  );
  assert.equal(
    hasActiveEntitlements(
      [{ ...activeGrant, revokedAt: new Date("2026-08-21T11:00:00.000Z") }],
      ["agent.access"],
      scope,
      now,
    ),
    false,
  );
  assert.equal(
    hasActiveEntitlements(
      [{ ...activeGrant, validFrom: new Date("2026-08-22T12:00:00.000Z") }],
      ["agent.access"],
      scope,
      now,
    ),
    false,
  );
});
