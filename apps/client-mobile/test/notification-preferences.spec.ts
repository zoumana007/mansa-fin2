import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  getClientNotificationPreferences,
  updateClientNotificationPreference,
} from "../src/api/notification-preferences";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-id",
};

void test("notification preferences use authenticated server-side settings", async () => {
  const calls: { method: string; url: string; body?: string }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    assert.equal(init?.redirect, "error");
    assert.equal(init?.cache, "no-store");
    assert.ok(init?.signal);
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ method: init?.method ?? "GET", url, ...(body === undefined ? {} : { body }) });
    return Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;
  await getClientNotificationPreferences(session, fetcher);
  await updateClientNotificationPreference(
    session,
    { category: "PROMOTION", channel: "PUSH", enabled: false },
    fetcher,
  );
  assert.deepEqual(calls, [
    { method: "GET", url: "https://api.mansa.test/v1/notifications/me/preferences" },
    {
      method: "PATCH",
      url: "https://api.mansa.test/v1/notifications/me/preferences",
      body: '{"category":"PROMOTION","channel":"PUSH","enabled":false}',
    },
  ]);
});
