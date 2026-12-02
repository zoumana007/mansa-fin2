import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  getClientProfileOverview,
  kycStatusLabel,
  resolveMansaPhoneContacts,
  saveClientProfile,
} from "../src/api/profile";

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

void test("profile creation normalizes the public username and uses the self-service endpoint", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let body: unknown;
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(url, "https://api.mansa.test/v1/profiles/me");
    assert.ok(init !== undefined);
    assert.equal(init.method, "PUT");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    if (typeof init.body !== "string") assert.fail("Profile body must be JSON");
    body = JSON.parse(init.body) as unknown;
    return Promise.resolve(
      new Response(
        JSON.stringify({
          id: "profile-id",
          mansaIdentifier: "mansa_public",
          username: "zou_mansa",
          firstName: "Zou",
          lastName: "Camara",
          version: 1,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;

  const profile = await saveClientProfile(
    session,
    { username: " Zou_Mansa ", firstName: " Zou ", lastName: " Camara " },
    fetcher,
  );
  assert.equal(profile.username, "zou_mansa");
  assert.deepEqual(body, { username: "zou_mansa", firstName: "Zou", lastName: "Camara" });
});

void test("profile writes do not trust a mismatched save or send to an insecure origin", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test",
    payerWalletId: "wallet-id",
  };
  const input = { username: "mansa_user", firstName: "Awa", lastName: "Camara" };
  let requests = 0;
  const fetcher: typeof fetch = () => {
    requests++;
    return Promise.resolve(
      Response.json({
        ...input,
        username: "different_user",
        id: "profile",
        mansaIdentifier: "mansa123",
        version: 1,
      }),
    );
  };
  await assert.rejects(
    saveClientProfile({ ...session, apiBaseUrl: "http://remote.test" }, input, fetcher),
  );
  assert.equal(requests, 0);
  await assert.rejects(saveClientProfile(session, input, fetcher), /ne confirme pas/);
});

void test("phone contact resolution posts only the selected phone numbers to the authenticated endpoint", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  let requestBody: unknown;
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (init === undefined) assert.fail("Verification request must include options");
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    requestBody = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    return Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  assert.deepEqual(await resolveMansaPhoneContacts(session, ["76 12 34 56"], "ML", fetcher), []);
  assert.equal(requestUrl, "https://api.mansa.test/v1/profiles/recipients/contacts");
  assert.deepEqual(requestBody, { contacts: ["76 12 34 56"], defaultCountryCode: "ML" });
});

void test("KYC statuses have explicit user-facing labels without changing unknown values", () => {
  assert.equal(kycStatusLabel("APPROVED"), "Approuvé");
  assert.equal(
    kycStatusLabel("ADDITIONAL_INFORMATION_REQUIRED"),
    "Informations complémentaires requises",
  );
  assert.equal(kycStatusLabel("FUTURE_STATUS"), "FUTURE_STATUS");
});
