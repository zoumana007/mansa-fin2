import assert from "node:assert/strict";
import test from "node:test";

import type { ClientSession } from "../src/api/client-session.js";
import { createExpenseGroup, listExpenseGroups } from "../src/api/transfers.js";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};

void test("expense groups use authenticated, bounded client routes", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
  }) as typeof fetch;

  assert.deepEqual(await listExpenseGroups(session, fetcher), []);
  await createExpenseGroup(
    session,
    {
      name: "Voyage à Dakar",
      countryCode: "ML",
      environment: "test",
      memberHandles: ["amina"],
    },
    fetcher,
  );

  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/transfers/expense-groups/me");
  assert.equal(requests[1]?.url, "https://api.mansa.test/v1/transfers/expense-groups");
  assert.equal(requests[1]?.init?.method, "POST");
});
