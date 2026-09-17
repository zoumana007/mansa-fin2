import assert from "node:assert/strict";
import test from "node:test";
import { getAnalyticalSplit, replaceAnalyticalSplit } from "../src/api/analytical-splits";

const session = { apiBaseUrl: "https://api.test/", accessToken: "token", payerWalletId: "wallet" };

void test("analytical split client reads and writes the revision contract", async () => {
  const calls: Request[] = [];
  const fetcher = (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(new Request(input, init));
    return Promise.resolve(
      new Response(
        JSON.stringify(
          init?.method === "PUT"
            ? [{ category: "Maison", amount: "100", currencyCode: "XOF" }]
            : {
                version: 2,
                currencyCode: "XOF",
                allocations: [{ category: "Maison", amount: "100" }],
              },
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  };
  assert.equal((await getAnalyticalSplit(session, "tx/1", fetcher))?.version, 2);
  await replaceAnalyticalSplit(
    session,
    "tx/1",
    "XOF",
    [{ category: "Maison", amount: "100" }],
    2,
    fetcher,
  );
  assert.equal(calls[0]?.url, "https://api.test/v1/transaction-category-splits/tx%2F1");
  assert.equal(calls[1]?.method, "PUT");
  assert.equal(calls[1].headers.get("authorization"), "Bearer token");
  assert.deepEqual(await calls[1].json(), {
    currencyCode: "XOF",
    allocations: [{ category: "Maison", amount: "100" }],
    expectedVersion: 2,
  });
});
