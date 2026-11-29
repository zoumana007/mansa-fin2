import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import { formatMinorAmount, getWalletSnapshot } from "../src/api/wallet";

void test("wallet snapshot reads server balance and bounded history with authentication", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet/id",
  };
  const calls: { url: string; authorization: string | null }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    assert.ok(init);
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.ok(init.signal);
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, authorization: new Headers(init.headers).get("authorization") });
    const payload = url.endsWith("/balance")
      ? {
          walletId: "wallet/id",
          currencyCode: "XOF",
          accountingBalance: "2500",
          availableBalance: "2500",
          reservedBalance: "0",
        }
      : [];
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  const result = await getWalletSnapshot(session, fetcher);
  assert.equal(result.balance.availableBalance, "2500");
  assert.deepEqual(
    calls.map((call) => call.url),
    [
      "https://api.mansa.test/v1/wallets/me/wallet%2Fid/balance",
      "https://api.mansa.test/v1/wallets/me/wallet%2Fid/history",
    ],
  );
  assert.ok(calls.every((call) => call.authorization === "Bearer access-token"));
});

void test("wallet reads reject unsafe destinations and hide backend error details", async () => {
  const session = {
    accessToken: "access-token",
    apiBaseUrl: "http://api.mansa.test",
    payerWalletId: "wallet",
  };
  let requests = 0;
  const fetcher: typeof fetch = () => {
    requests++;
    return Promise.resolve(Response.json({ message: "internal details" }, { status: 503 }));
  };
  await assert.rejects(getWalletSnapshot(session, fetcher), /Destination/);
  assert.equal(requests, 0);
  await assert.rejects(
    getWalletSnapshot({ ...session, apiBaseUrl: "https://api.mansa.test" }, fetcher),
    { message: "Les données du compte sont indisponibles." },
  );
});

void test("minor-unit formatting preserves precision without converting amounts to Number", () => {
  assert.equal(formatMinorAmount("12345678901234567890", "XOF"), "12 345 678 901 234 567 890 XOF");
  assert.equal(formatMinorAmount("12345", "EUR"), "123,45 EUR");
  assert.equal(formatMinorAmount("not-a-number", "XOF"), "not-a-number XOF");
});
