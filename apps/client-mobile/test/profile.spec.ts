import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import { getClientProfileOverview, kycStatusLabel } from "../src/api/profile";

void test("profile and KYC status use authenticated self-service endpoints", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  const calls: string[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    calls.push(url);
    return Promise.resolve(
      new Response("null", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  assert.deepEqual(await getClientProfileOverview(session, fetcher), { profile: null, kyc: null });
  assert.deepEqual(calls, [
    "https://api.mansa.test/v1/profiles/me",
    "https://api.mansa.test/v1/kyc/me",
  ]);
});

void test("KYC statuses have explicit user-facing labels without changing unknown values", () => {
  assert.equal(kycStatusLabel("APPROVED"), "Approuvé");
  assert.equal(
    kycStatusLabel("ADDITIONAL_INFORMATION_REQUIRED"),
    "Informations complémentaires requises",
  );
  assert.equal(kycStatusLabel("FUTURE_STATUS"), "FUTURE_STATUS");
});
