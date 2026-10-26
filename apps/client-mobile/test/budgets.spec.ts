import assert from "node:assert/strict";
import test from "node:test";
import { createClientBudget, getClientBudgetUsage, listClientBudgets } from "../src/api/budgets.js";
import type { ClientSession } from "../src/api/client-session.js";
const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};
void test("budget API is authenticated and uses bounded self-service routes", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    return Promise.resolve(
      new Response(
        JSON.stringify(
          init?.method === "POST"
            ? {
                ...JSON.parse(init.body as string),
                id: "budget-a",
                status: "ACTIVE",
                scopeValue: "transport",
              }
            : [],
        ),
        { status: 200 },
      ),
    );
  }) as typeof fetch;
  assert.deepEqual(await listClientBudgets(session, fetcher), []);
  assert.deepEqual(await getClientBudgetUsage(session, fetcher), []);
  await createClientBudget(
    session,
    {
      title: "Transport",
      scope: "CATEGORY",
      scopeValue: "transport",
      walletId: "wallet-a",
      currencyCode: "XOF",
      limitAmount: "12000",
      periodStart: "2027-01-01T00:00:00.000Z",
      periodEnd: "2027-02-01T00:00:00.000Z",
    },
    fetcher,
  );
  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/budgets");
  assert.equal(requests[1]?.url, "https://api.mansa.test/v1/budgets/usage");
  assert.equal(requests[2]?.init?.method, "POST");
});
