import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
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
const promotion = {
  category: "PROMOTION",
  channel: "PUSH",
  enabled: false,
  mandatory: false,
  quietHoursStartMinute: null,
  quietHoursEndMinute: null,
  locale: null,
} as const;

void test("notification preferences use authenticated server-side settings", async () => {
  const calls: { method: string; url: string; body?: string }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.ok(init);
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal);
    const body = typeof init.body === "string" ? init.body : undefined;
    calls.push({ method: init.method ?? "GET", url, ...(body === undefined ? {} : { body }) });
    return Promise.resolve(Response.json(init.method === "PATCH" ? promotion : [promotion]));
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

void test("preferences reject duplicate, malformed and disabled mandatory settings", async () => {
  for (const payload of [
    {},
    [promotion, promotion],
    [{ ...promotion, channel: "OTHER" }],
    [{ ...promotion, mandatory: true }],
    [{ ...promotion, quietHoursEndMinute: 1440 }],
  ]) {
    await assert.rejects(
      getClientNotificationPreferences(session, () => Promise.resolve(Response.json(payload))),
      /invalides/,
    );
  }
});

void test("an update only accepts confirmation for the requested category, channel and state", async () => {
  for (const returned of [
    { ...promotion, category: "INFORMATION" },
    { ...promotion, channel: "EMAIL" },
    { ...promotion, enabled: true },
  ]) {
    await assert.rejects(
      updateClientNotificationPreference(session, promotion, () =>
        Promise.resolve(Response.json(returned)),
      ),
      /invalides/,
    );
  }
});

void test("preferences suppress stale results and require refresh after an uncertain write", () => {
  const source = readFileSync(
    new URL("../src/screens/NotificationPreferencesScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(source.includes("active.current !== null"));
  assert.ok(source.includes("requests.invalidate()"));
  assert.ok(source.includes("if (!current()) return;"));
  assert.ok(source.includes("item.mandatory || updating !== null"));
  assert.match(source, /setItems\(null\);\s*setError\(\s*"Impossible de confirmer/);
  assert.ok(source.includes("Actualiser les préférences"));
});
