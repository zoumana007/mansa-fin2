import assert from "node:assert/strict";
import test from "node:test";
import {
  getClientMerchantSpendingSummary,
  getClientSpendingPeriodComparison,
  getClientSubscriptionCandidates,
  getClientSubscriptionOverview,
  getClientSubscriptionPriceChanges,
  getClientUnusualMerchantSpending,
  listClientTransactionCategories,
  setClientTransactionCategory,
} from "../src/api/transaction-categories.js";
import type { ClientSession } from "../src/api/client-session.js";
const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};
void test("transaction categories use authenticated owner-scoped routes", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    const payload =
      init?.method === "POST"
        ? { id: "category", transactionId: "transaction/a", category: "transport", source: "USER" }
        : [];
    return Promise.resolve(Response.json(payload));
  }) as typeof fetch;
  await listClientTransactionCategories(session, fetcher);
  await getClientSpendingPeriodComparison(session, fetcher);
  await getClientMerchantSpendingSummary(session, fetcher);
  await getClientSubscriptionCandidates(session, fetcher);
  await getClientSubscriptionOverview(session, fetcher);
  await getClientSubscriptionPriceChanges(session, fetcher);
  await getClientUnusualMerchantSpending(session, fetcher);
  await setClientTransactionCategory(session, "transaction/a", "transport", fetcher);
  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/transaction-categories");
  assert.equal(
    requests[1]?.url,
    "https://api.mansa.test/v1/transaction-categories/summary/periods",
  );
  assert.equal(
    requests[2]?.url,
    "https://api.mansa.test/v1/transaction-categories/summary/merchants",
  );
  assert.equal(
    requests[3]?.url,
    "https://api.mansa.test/v1/transaction-categories/summary/subscriptions",
  );
  assert.equal(
    requests[4]?.url,
    "https://api.mansa.test/v1/transaction-categories/summary/subscriptions/overview",
  );
  assert.equal(
    requests[5]?.url,
    "https://api.mansa.test/v1/transaction-categories/summary/subscriptions/price-changes",
  );
  assert.equal(
    requests[6]?.url,
    "https://api.mansa.test/v1/transaction-categories/summary/unusual",
  );
  assert.match(String(requests[7]?.url), /transaction%2Fa$/);
});
