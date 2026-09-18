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
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    calls.push({
      method: init?.method ?? "GET",
      url: new Request(input).url,
    });
    const body = init?.method === "DELETE" ? '{"current":true,"revoked":1}' : "[]";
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

void test("security session failures surface the safe backend message", async () => {
  const fetcher: typeof fetch = () =>
    Promise.resolve(
      new Response(JSON.stringify({ message: "MFA required" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
    );
  await assert.rejects(() => revokeAllSecuritySessions(session, fetcher), /MFA required/);
});
