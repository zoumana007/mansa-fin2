import assert from "node:assert/strict";
import test from "node:test";
import { AgentAuthApiError, loginAgent, refreshAgentSession } from "../src/api/auth";
import { parseStoredAgentSession } from "../src/api/session-record";

void test("Agent login validates enrollment before returning a session", async () => {
  const calls: string[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    if (url.endsWith("/v1/auth/login"))
      return Promise.resolve(
        new Response('{"accessToken":"access","refreshToken":"refresh","expiresIn":900}', {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access");
    return Promise.resolve(
      new Response('{"agentId":"agent-id","agentStatus":"ACTIVE","positions":[]}', {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  const session = await loginAgent(
    "https://api.mansa.test/",
    { email: "agent@mansa.test", password: "password", deviceIdentifier: "device-id" },
    fetcher,
  );
  assert.equal(session.agentId, "agent-id");
  assert.equal(session.apiBaseUrl, "https://api.mansa.test");
  assert.deepEqual(calls, [
    "https://api.mansa.test/v1/auth/login",
    "https://api.mansa.test/v1/agent/float",
  ]);
});

void test("Agent login revokes tokens when the account is not enrolled", async () => {
  const calls: string[] = [];
  const fetcher = ((input: URL | RequestInfo) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    if (url.endsWith("/v1/auth/login"))
      return Promise.resolve(
        new Response('{"accessToken":"access","refreshToken":"refresh","expiresIn":900}', {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    if (url.endsWith("/v1/agent/float"))
      return Promise.resolve(
        new Response('{"message":"Cash Agent not found"}', {
          status: 404,
          headers: { "content-type": "application/json" },
        }),
      );
    return Promise.resolve(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  await assert.rejects(
    loginAgent(
      "https://api.mansa.test",
      { email: "user@mansa.test", password: "password", deviceIdentifier: "device-id" },
      fetcher,
    ),
    (error: unknown) => error instanceof AgentAuthApiError && error.status === 404,
  );
  assert.equal(calls.at(-1), "https://api.mansa.test/v1/auth/logout");
});

void test("Agent refresh rotates tokens and stored records reject incomplete sessions", async () => {
  const session = {
    accessToken: "old-access",
    refreshToken: "old-refresh",
    accessTokenExpiresAt: "2026-08-10T00:00:00.000Z",
    agentId: "agent-id",
    apiBaseUrl: "https://api.mansa.test",
  };
  const fetcher = (() =>
    Promise.resolve(
      new Response('{"accessToken":"new-access","refreshToken":"new-refresh","expiresIn":900}', {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    )) as typeof fetch;
  const refreshed = await refreshAgentSession(session, fetcher);
  assert.equal(refreshed.agentId, "agent-id");
  assert.equal(refreshed.accessToken, "new-access");
  assert.equal(parseStoredAgentSession(JSON.stringify(session))?.agentId, "agent-id");
  assert.equal(parseStoredAgentSession('{"accessToken":"incomplete"}'), null);
});
