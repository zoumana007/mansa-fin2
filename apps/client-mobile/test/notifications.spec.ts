import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  archiveClientNotification,
  getClientNotifications,
  getClientNotificationPage,
  markAllClientNotificationsRead,
  markClientNotificationRead,
  notificationCategoryLabel,
  notificationPriorityLabel,
  notificationStatusLabel,
} from "../src/api/notifications";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-id",
};

void test("notification center uses authenticated self-service endpoints", async () => {
  const calls: { method: string; url: string }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.ok(init);
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal);
    calls.push({ method: init.method ?? "GET", url });
    const body = url.includes("/me/page")
      ? '{"items":[],"nextCursor":null}'
      : url.endsWith("read-all")
        ? '{"updated":1}'
        : url.endsWith("/read")
          ? '{"id":"notification-id"}'
          : "[]";
    return Promise.resolve(
      new Response(body, { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  assert.deepEqual(await getClientNotifications(session, fetcher), []);
  assert.deepEqual(
    await getClientNotificationPage(session, { cursor: "cursor-id", limit: 25 }, fetcher),
    {
      items: [],
      nextCursor: null,
    },
  );
  await markClientNotificationRead(session, "notification/id", fetcher);
  await archiveClientNotification(session, "notification/id", fetcher);
  assert.deepEqual(await markAllClientNotificationsRead(session, fetcher), { updated: 1 });
  assert.deepEqual(calls, [
    { method: "GET", url: "https://api.mansa.test/v1/notifications/me" },
    {
      method: "GET",
      url: "https://api.mansa.test/v1/notifications/me/page?cursor=cursor-id&limit=25",
    },
    {
      method: "POST",
      url: "https://api.mansa.test/v1/notifications/me/notification%2Fid/read",
    },
    {
      method: "POST",
      url: "https://api.mansa.test/v1/notifications/me/notification%2Fid/archive",
    },
    { method: "POST", url: "https://api.mansa.test/v1/notifications/me/read-all" },
  ]);
});

void test("notification requests reject insecure destinations and hide backend error details", async () => {
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(new Response('{"message":"internal-only-detail"}', { status: 500 }));
  };
  await assert.rejects(
    getClientNotifications({ ...session, apiBaseUrl: "http://remote.test" }, fetcher),
  );
  assert.equal(calls, 0);
  await assert.rejects(getClientNotifications(session, fetcher), {
    message: "Les notifications sont indisponibles. Réessayez.",
  });
  assert.equal(calls, 1);
});

void test("notification labels remain forward compatible", () => {
  assert.equal(notificationCategoryLabel("SECURITY"), "Sécurité");
  assert.equal(notificationCategoryLabel("FUTURE_CATEGORY"), "FUTURE_CATEGORY");
  assert.equal(notificationPriorityLabel("CRITICAL"), "Critique");
  assert.equal(notificationPriorityLabel("FUTURE_PRIORITY"), "FUTURE_PRIORITY");
  assert.equal(notificationStatusLabel("EXPIRED"), "Expirée");
  assert.equal(notificationStatusLabel("FUTURE_STATUS"), "FUTURE_STATUS");
});

void test("notification centre keeps search local to already authorized notifications", async () => {
  const source = await readFile(
    new URL("../src/screens/NotificationsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /accessibilityLabel="Rechercher dans les notifications"/);
  assert.match(
    source,
    /notification\.title, notification\.body, notification\.type, notification\.publicReference/,
  );
  assert.doesNotMatch(source, /search=|query=/);
  assert.ok(source.includes("active.current !== null"));
  assert.ok(source.includes("requests.invalidate()"));
  assert.match(source, /nextCursor === notification\.id[\s\S]*setNextCursor\(null\)/);
});
