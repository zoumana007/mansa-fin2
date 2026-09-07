import assert from "node:assert/strict";
import test from "node:test";

import { loginControl, stepUpControlWithPasskey } from "../src/auth/control-auth-client";

void test("Control login derives permissions and MFA from the server context", async () => {
  const calls: string[] = [];
  const fetcher = ((input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push(url);
    return Promise.resolve(
      new Response(
        JSON.stringify(
          url.endsWith("/login")
            ? { accessToken: "access", refreshToken: "refresh" }
            : { authenticated: true, mfaVerified: false, permissions: ["rbac.role.read"] },
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;
  const session = await loginControl(
    "https://api.mansa.test/",
    { email: "admin@mansa.test", password: "secret", device: { identifier: "device-id" } },
    fetcher,
  );
  assert.deepEqual(calls, [
    "https://api.mansa.test/v1/auth/login",
    "https://api.mansa.test/v1/identity/access/me",
  ]);
  assert.equal(session.access.mfaVerified, false);
  assert.equal(session.access.permissions.has("rbac.role.read"), true);
});

void test("Control trusts MFA only after server verification and access refresh", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, ...(init === undefined ? {} : { init }) });
    const payload = url.endsWith("/options")
      ? { challengeId: "challenge-id", options: { challenge: "challenge" } }
      : url.endsWith("/access/me")
        ? { authenticated: true, mfaVerified: true, permissions: ["support.operator.read"] }
        : { verified: true };
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;
  const session = await stepUpControlWithPasskey(
    {
      apiBaseUrl: "https://api.mansa.test",
      accessToken: "access",
      access: { authenticated: true, mfaVerified: false, permissions: new Set() },
    },
    (options) => {
      assert.deepEqual(options, { challenge: "challenge" });
      return Promise.resolve({ id: "challenge" });
    },
    fetcher,
  );
  assert.equal(session.access.mfaVerified, true);
  assert.equal(calls.length, 3);
  assert.equal(
    calls[1]?.init?.body,
    JSON.stringify({ challengeId: "challenge-id", response: { id: "challenge" } }),
  );
  for (const call of calls) assert.equal(call.init?.cache, "no-store");
});
