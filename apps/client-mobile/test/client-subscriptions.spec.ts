import assert from "node:assert/strict";
import test from "node:test";

import {
  archiveClientSubscription,
  createClientSubscription,
  listClientSubscriptions,
  linkClientSubscriptionTransaction,
  updateClientSubscriptionStatus,
} from "../src/api/client-subscriptions.js";
import type { ClientSession } from "../src/api/client-session.js";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};
const subscription = {
  id: "subscription-a",
  displayName: "Musique",
  currencyCode: "XOF",
  amount: "2500",
  frequency: "MONTHLY",
  customFrequencyDays: null,
  nextBillingAt: null,
  status: "ACTIVE",
  isEssential: false,
  note: null,
  createdAt: "2027-01-01T00:00:00.000Z",
  updatedAt: "2027-01-01T00:00:00.000Z",
};

void test("personal subscription API uses authenticated private routes", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  let firstAuthorization: string | undefined;
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    if (
      requests.length === 1 &&
      init?.headers !== undefined &&
      !(init.headers instanceof Headers)
    ) {
      firstAuthorization = (init.headers as Record<string, string>).authorization;
    }
    return Promise.resolve(
      new Response(JSON.stringify(init?.method === "GET" ? [subscription] : subscription)),
    );
  }) as typeof fetch;

  assert.deepEqual(await listClientSubscriptions(session, fetcher), [subscription]);
  await createClientSubscription(
    session,
    { displayName: "Musique", currencyCode: "XOF", amount: "2500", frequency: "MONTHLY" },
    fetcher,
  );
  await archiveClientSubscription(session, "subscription-a", fetcher);
  await updateClientSubscriptionStatus(session, "subscription-a", "PAUSED", fetcher);
  await linkClientSubscriptionTransaction(session, "subscription-a", "transaction-a", fetcher);

  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/client-subscriptions");
  assert.equal(requests[1]?.init?.method, "POST");
  assert.equal(
    requests[2]?.url,
    "https://api.mansa.test/v1/client-subscriptions/subscription-a/archive",
  );
  assert.equal(
    requests[3]?.url,
    "https://api.mansa.test/v1/client-subscriptions/subscription-a/status",
  );
  assert.equal(firstAuthorization, "Bearer access-token");
  assert.equal(
    requests[4]?.url,
    "https://api.mansa.test/v1/client-subscriptions/subscription-a/transactions/transaction-a",
  );
});
