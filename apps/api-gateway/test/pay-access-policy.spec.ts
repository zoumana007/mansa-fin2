/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canAccessStore,
  canManageBindings,
  isActiveMembership,
} from "../src/pay/pay-access-policy.js";

const active = {
  status: "ACTIVE",
  role: "CASHIER",
  validFrom: new Date("2026-01-01"),
  expiresAt: null,
  revokedAt: null,
} as const;

test("revoked, expired and future MANSA Pay memberships are denied", () => {
  const now = new Date("2026-08-22T12:00:00Z");
  assert.equal(isActiveMembership(active, now), true);
  assert.equal(isActiveMembership({ ...active, revokedAt: now }, now), false);
  assert.equal(isActiveMembership({ ...active, expiresAt: now }, now), false);
  assert.equal(isActiveMembership({ ...active, validFrom: new Date("2026-08-23") }, now), false);
});

test("store scope is fail-closed and binding management is role-bound", () => {
  assert.equal(canAccessStore([], "store-a"), false);
  assert.equal(canAccessStore([{ storeId: "store-b" }], "store-a"), false);
  assert.equal(canAccessStore([{ storeId: "store-a" }], "store-a"), true);
  assert.equal(canManageBindings("OWNER"), true);
  assert.equal(canManageBindings("MANAGER"), true);
  assert.equal(canManageBindings("CASHIER"), false);
});
