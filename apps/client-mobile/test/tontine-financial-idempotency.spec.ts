import assert from "node:assert/strict";
import test from "node:test";
import {
  initiateClientTontineContribution,
  settleClientTontineContribution,
} from "../src/api/tontines.js";

void test("initiation transmits its existing key; settlement retries use a stable separate key", async () => {
  const session = {
    accessToken: "token",
    apiBaseUrl: "https://api.mansa.test",
    payerWalletId: "wallet",
  };
  const calls: RequestInit[] = [];
  const fetcher = ((_url: unknown, init?: RequestInit) => {
    assert.ok(init);
    calls.push(init);
    return Promise.resolve(new Response(JSON.stringify({ status: "CONFIRMED" }), { status: 201 }));
  }) as typeof fetch;
  await initiateClientTontineContribution(
    session,
    "tcn_one",
    { sourceWalletId: "wallet", idempotencyKey: "init-key" },
    fetcher,
  );
  await settleClientTontineContribution(session, "tcn_one", fetcher);
  await settleClientTontineContribution(session, "tcn_one", fetcher);
  await settleClientTontineContribution(session, "tcn_two", fetcher);
  const [initiated, first, replay, other] = calls;
  assert.ok(initiated && first && replay && other);
  assert.equal(new Headers(initiated.headers).get("Idempotency-Key"), "init-key");
  const key = new Headers(first.headers).get("Idempotency-Key");
  assert.ok(key);
  assert.notEqual(key, "init-key");
  assert.equal(new Headers(replay.headers).get("Idempotency-Key"), key);
  assert.notEqual(new Headers(other.headers).get("Idempotency-Key"), key);
  assert.equal(first.body, "{}");
});
