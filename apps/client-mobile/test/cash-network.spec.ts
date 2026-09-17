import assert from "node:assert/strict";
import test from "node:test";

import {
  authorizeClientCashWithdrawal,
  cancelClientCashWithdrawalAuthorization,
  cashAmountToMinor,
  getClientCashReceipt,
  getClientCashWithdrawalAuthorization,
  listClientCashAgents,
  listClientCashReceipts,
  listClientCashTransactions,
  listClientCashWithdrawalAuthorizations,
  openClientCashDispute,
  quoteClientCashFee,
} from "../src/api/cash-network";
import type { ClientSession } from "../src/api/client-session";

const session: ClientSession = {
  accessToken: "token",
  apiBaseUrl: "https://api.example.test/",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};

void test("cash amount conversion respects zero-decimal currencies", () => {
  assert.equal(cashAmountToMinor("1500", "XOF"), "1500");
  assert.throws(() => cashAmountToMinor("15,50", "XOF"));
});

void test("client cash agent directory uses authenticated wallet route", async () => {
  let requestUrl = "";
  let authorization = "";
  const fetcher: typeof fetch = (input, init) => {
    requestUrl = new Request(input).url;
    authorization = new Headers(init?.headers).get("authorization") ?? "";
    return Promise.resolve(
      new Response(
        JSON.stringify({
          wallet: {
            id: session.payerWalletId,
            countryCode: "ML",
            currencyCode: "XOF",
            environment: "production",
          },
          agents: [],
          locationDataAvailable: false,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  };

  await listClientCashAgents(session, fetcher);
  assert.equal(
    requestUrl,
    `https://api.example.test/v1/client/cash/wallets/${session.payerWalletId}/agents`,
  );
  assert.equal(authorization, "Bearer token");
});

void test("client cash quote never sends country, environment or fee internals from the mobile", async () => {
  let body: unknown = null;
  const fetcher: typeof fetch = (_input, init) => {
    body = JSON.parse(typeof init?.body === "string" ? init.body : "null");
    return Promise.resolve(
      new Response(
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
      ),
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

void test("client cash withdrawal lifecycle uses only authenticated client routes", async () => {
  const requests: { url: string; method: string; body: unknown }[] = [];
  const fetcher: typeof fetch = (input, init) => {
    const url = new Request(input).url;
    requests.push({
      url,
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
    });
    const payload =
      url.endsWith("/withdrawal-authorizations") && init?.method === "POST"
        ? {
            authorizationId: "authorization-1",
            authorizationToken: "temporary-token",
            status: "ACTIVE",
            agentReference: "agt_public_1",
            amount: "10000",
            feeAmount: "100",
            totalCustomerDebit: "10100",
            currencyCode: "XOF",
            expiresAt: "2026-09-17T12:05:00.000Z",
          }
        : url.endsWith("/cancel")
          ? { authorizationId: "authorization-1", status: "CANCELLED", cancelledAt: "now" }
          : [];
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status: init?.method === "POST" ? 201 : 200,
        headers: { "content-type": "application/json" },
      }),
    );
  };

  await authorizeClientCashWithdrawal(session, "agt_public_1", "10000", fetcher);
  await listClientCashWithdrawalAuthorizations(session, fetcher);
  await cancelClientCashWithdrawalAuthorization(session, "authorization-1", fetcher);
  await listClientCashTransactions(session, fetcher);
  await listClientCashReceipts(session, fetcher);
  await openClientCashDispute(
    session,
    "transaction-1",
    "Le montant de cette opération est incorrect.",
    fetcher,
  );

  assert.deepEqual(requests[0], {
    url: "https://api.example.test/v1/client/cash/withdrawal-authorizations",
    method: "POST",
    body: {
      walletId: session.payerWalletId,
      agentReference: "agt_public_1",
      amount: "10000",
    },
  });
  assert.equal(
    requests[2]?.url.endsWith("/withdrawal-authorizations/authorization-1/cancel"),
    true,
  );
  assert.deepEqual(requests[5]?.body, {
    reason: "Le montant de cette opération est incorrect.",
  });
  assert.equal(JSON.stringify(requests).includes("countryCode"), false);
  assert.equal(JSON.stringify(requests).includes("environment"), false);
});

void test("cash status and receipt detail remain scoped to opaque identifiers", async () => {
  const urls: string[] = [];
  const fetcher: typeof fetch = (input) => {
    const url = new Request(input).url;
    urls.push(url);
    const payload = url.includes("withdrawal-authorizations")
      ? {
          authorizationId: "authorization-1",
          status: "CONSUMED",
          agentReference: "agt_public_1",
          amount: "10000",
          feeAmount: "100",
          totalCustomerDebit: "10100",
          currencyCode: "XOF",
          expiresAt: "2026-09-17T12:05:00.000Z",
        }
      : {
          id: "receipt-1",
          reference: "rcp_1",
          operationType: "WITHDRAWAL",
          agentReference: "agt_public_1",
          amount: "10000",
          feeAmount: "100",
          total: "10100",
          currencyCode: "XOF",
          status: "COMPLETED",
          issuedAt: "2026-09-17T12:00:00.000Z",
          verificationPayload: "mansa://cash-receipts/verify/opaque-token",
        };
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  };

  await getClientCashWithdrawalAuthorization(session, "authorization-1", fetcher);
  await getClientCashReceipt(session, "receipt-1", fetcher);

  assert.deepEqual(urls, [
    "https://api.example.test/v1/client/cash/withdrawal-authorizations/authorization-1",
    "https://api.example.test/v1/client/cash/receipts/receipt-1",
  ]);
});
