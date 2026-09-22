import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  getClientPaymentReceipts,
  getPaymentReceipt,
  getPaymentsOverview,
} from "../src/api/payments";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-id",
};

void test("payment history and receipts use authenticated self-service endpoints", async () => {
  const calls: string[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    calls.push(url);
    return Promise.resolve(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  await getPaymentsOverview(session, fetcher);
  assert.deepEqual(calls, [
    "https://api.mansa.test/v1/payments/me",
    "https://api.mansa.test/v1/payments/me/receipts",
  ]);
});

void test("receipt detail remains scoped to its opaque identifier", async () => {
  let requestedUrl = "";
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestedUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    return Promise.resolve(
      new Response(JSON.stringify({ id: "receipt-id" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;
  await getPaymentReceipt(session, "receipt/id", fetcher);
  assert.equal(requestedUrl, "https://api.mansa.test/v1/payments/me/receipts/receipt%2Fid");
});

void test("payment receipt list remains authenticated and scoped to the client", async () => {
  let requestedUrl = "";
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestedUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    return Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;
  assert.deepEqual(await getClientPaymentReceipts(session, fetcher), []);
  assert.equal(requestedUrl, "https://api.mansa.test/v1/payments/me/receipts");
});
