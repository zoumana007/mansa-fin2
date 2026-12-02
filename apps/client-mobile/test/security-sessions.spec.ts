import assert from "node:assert/strict";
import test from "node:test";

import type { ClientSession } from "../src/api/client-session";
import {
  listSecuritySessions,
  revokeAllSecuritySessions,
  revokeSecuritySession,
} from "../src/api/security-sessions";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};

void test("security sessions use only authenticated self-service routes", async () => {
  const calls: { method: string; url: string }[] = [];
  const fetcher: typeof fetch = (input, init) => {
    assert.ok(init);
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal);
    const url = new Request(input).url;
    calls.push({
      method: init.method ?? "GET",
      url,
    });
    const body =
      init.method !== "DELETE"
        ? "[]"
        : url.endsWith("session%2Fid")
          ? '{"id":"session/id","current":false,"revoked":true}'
          : '{"current":true,"revoked":1}';
    return Promise.resolve(
      new Response(body, { status: 200, headers: { "content-type": "application/json" } }),
    );
  };

  assert.deepEqual(await listSecuritySessions(session, fetcher), []);
  await revokeSecuritySession(session, "session/id", fetcher);
  assert.deepEqual(await revokeAllSecuritySessions(session, fetcher), {
    current: true,
    revoked: 1,
  });
  assert.deepEqual(calls, [
    { method: "GET", url: "https://api.mansa.test/v1/identity/access/sessions" },
    {
      method: "DELETE",
      url: "https://api.mansa.test/v1/identity/access/sessions/session%2Fid",
    },
    { method: "DELETE", url: "https://api.mansa.test/v1/identity/access/sessions" },
  ]);
});

void test("security session failures show safe local copy", async () => {
  const fetcher: typeof fetch = () =>
    Promise.resolve(
      new Response(JSON.stringify({ message: "internal-only-detail" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
    );
  await assert.rejects(
    () => revokeAllSecuritySessions(session, fetcher),
    /authentification renforcée/,
  );
});

void test("revocation never trusts another session's confirmation or a malformed count", async () => {
  await assert.rejects(
    revokeSecuritySession(session, "expected", () =>
      Promise.resolve(Response.json({ id: "another", current: true, revoked: true })),
    ),
    /invalide/,
  );
  await assert.rejects(
    revokeAllSecuritySessions(session, () =>
      Promise.resolve(Response.json({ current: true, revoked: -1 })),
    ),
    /invalide/,
  );
  let called = false;
  await assert.rejects(
    listSecuritySessions({ ...session, apiBaseUrl: "http://remote.test" }, () => {
      called = true;
      return Promise.resolve(Response.json([]));
    }),
  );
  assert.equal(called, false);
});
