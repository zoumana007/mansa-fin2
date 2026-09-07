import assert from "node:assert/strict";
import test from "node:test";

import {
  canReadPermissions,
  canReadRoles,
  listControlPermissions,
  listControlRoles,
} from "../src/rbac/rbac-client";

const session = (permissions: string[], mfaVerified = true) => ({
  apiBaseUrl: "https://api.mansa.test/",
  accessToken: "admin-token",
  access: { authenticated: true, mfaVerified, permissions: new Set(permissions) },
});

void test("RBAC clients fail closed without MFA or exact permissions", () => {
  assert.equal(canReadRoles(session(["rbac.role.read"], false).access), false);
  assert.equal(canReadPermissions(session(["rbac.permission.read"], false).access), false);
  const fetcher = (() => assert.fail("Unauthorized RBAC request")) as typeof fetch;
  assert.throws(() => listControlRoles(session([], true), fetcher));
  assert.throws(() => listControlPermissions(session(["rbac.role.read"], true), fetcher));
});

void test("RBAC clients use uncached authenticated endpoints", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, ...(init === undefined ? {} : { init }) });
    return Promise.resolve(new Response("[]", { status: 200 }));
  }) as typeof fetch;
  await listControlRoles(session(["rbac.role.read"]), fetcher);
  await listControlPermissions(session(["rbac.permission.read"]), fetcher);
  assert.deepEqual(
    calls.map(({ url }) => url),
    ["https://api.mansa.test/v1/admin/roles", "https://api.mansa.test/v1/admin/permissions"],
  );
  for (const call of calls) {
    assert.ok(call.init !== undefined);
    assert.equal(call.init.cache, "no-store");
    assert.equal(new Headers(call.init.headers).get("authorization"), "Bearer admin-token");
  }
});
