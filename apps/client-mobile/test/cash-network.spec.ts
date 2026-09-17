import assert from "node:assert/strict";
import test from "node:test";

import { cashAmountToMinor, listClientCashAgents, quoteClientCashFee } from "../src/api/cash-network";
import type { ClientSession } from "../src/api/client-session";

const session: ClientSession = {
  accessToken: "token",
  apiBaseUrl: "https://api.example.test/",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};

test("cash amount conversion respects zero-decimal currencies", () => {
  assert.equal(cashAmountToMinor("1500", "XOF"), "1500");
  assert.throws(() => cashAmountToMinor("15,50", "XOF"));
});

test("client cash agent directory uses authenticated wallet route", async () => {
  let requestUrl = "";
  let authorization = "";
  const fetcher: typeof fetch = async (input, init) => {
    requestUrl = String(input);
    authorization = new Headers(init?.headers).get("authorization") ?? "";
    return new Response(
      JSON.stringify({
        wallet: { id: session.payerWalletId, countryCode: "ML", currencyCode: "XOF", environment: "production" },
        agents: [],
        locationDataAvailable: false,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  await listClientCashAgents(session, fetcher);
  assert.equal(requestUrl, `https://api.example.test/v1/client/cash/wallets/${session.payerWalletId}/agents`);
  assert.equal(authorization, "Bearer token");
});

test("client cash quote never sends country, environment or fee internals from the mobile", async () => {
  let body: unknown = null;
  const fetcher: typeof fetch = async (_input, init) => {
    body = JSON.parse(String(init?.body));
    return new Response(
      JSON.stringify({
        operationType: "WITHDRAWAL",
        currencyCode: "XOF",
        amount: "10000",
        feeAmount: "100",
        totalCustomerDebit: "10100",
        ruleVersion: 2,
        effectiveFrom: "2026-09-01T00:00:00.000Z",
        effectiveTo: null,
      }),
      { status: 201, headers: { "content-type": "application/json" } },
    );
  };

  const quote = await quoteClientCashFee(session, "WITHDRAWAL", "10000", fetcher);
  assert.deepEqual(body, {
    walletId: session.payerWalletId,
    operationType: "WITHDRAWAL",
    amount: "10000",
  });
  assert.equal(quote.totalCustomerDebit, "10100");
});
