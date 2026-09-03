import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import { startInitialKyc } from "../src/api/kyc";

void test("initial KYC starts through the authenticated self-service endpoint", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestBody: unknown;
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(url, "https://api.mansa.test/v1/kyc/me/start");
    assert.ok(init !== undefined);
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    if (typeof init.body !== "string") throw new Error("Expected a JSON request body");
    requestBody = JSON.parse(init.body) as unknown;
    return Promise.resolve(
      new Response(
        JSON.stringify({
          countryCode: "ML",
          level: "LEVEL_0",
          requestedLevel: "LEVEL_1",
          status: "IN_PROGRESS",
          decisionReason: null,
          submittedAt: null,
          reviewedAt: null,
          expiresAt: null,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;

  const result = await startInitialKyc(session, "ml", fetcher);
  assert.equal(result.status, "IN_PROGRESS");
  assert.deepEqual(requestBody, { countryCode: "ML", requestedLevel: "LEVEL_1" });
});

void test("initial KYC surfaces backend errors without leaking request internals", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test",
    payerWalletId: "wallet-id",
  };
  const fetcher = (() =>
    Promise.resolve(
      new Response(JSON.stringify({ message: "KYC country must match user country" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      }),
    )) as typeof fetch;

  await assert.rejects(
    startInitialKyc(session, "SN", fetcher),
    /KYC country must match user country/,
  );
});
