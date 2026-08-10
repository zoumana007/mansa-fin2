import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import { getClientTransfers, transferStatusLabel } from "../src/api/transfers";

void test("transfer history uses the authenticated self-service endpoint", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    return Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  assert.deepEqual(await getClientTransfers(session, fetcher), []);
  assert.equal(requestUrl, "https://api.mansa.test/v1/transfers/me");
});

void test("transfer statuses remain forward compatible", () => {
  assert.equal(transferStatusLabel("COMPLETED"), "Terminé");
  assert.equal(transferStatusLabel("REVERSED"), "Reversé");
  assert.equal(transferStatusLabel("FUTURE_STATUS"), "FUTURE_STATUS");
});
