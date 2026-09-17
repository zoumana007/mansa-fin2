import assert from "node:assert/strict";
import test from "node:test";
import {
  AnalyticalSplitApiError,
  getAnalyticalSplitContext,
  replaceAnalyticalSplit,
} from "../src/api/analytical-splits";

const session = { apiBaseUrl: "https://api.test", accessToken: "test", payerWalletId: "wallet" };
const payload =
  (body: unknown, status = 200): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));

void test("a first analytical allocation receives an authoritative total and null revision", async () => {
  let url: unknown;
  const result = await getAnalyticalSplitContext(session, "tx/1", (input, init) => {
    url = input;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test");
    return payload({ baseAmount: "9007199254740993", currencyCode: "XOF", revision: null })(
      input,
      init,
    );
  });
  assert.equal(url, "https://api.test/v1/transaction-category-splits/tx%2F1/context");
  assert.equal(result.baseAmount, "9007199254740993");
  assert.equal(result.revision, null);
});

void test("context rejects malformed totals, revisions and mismatched allocations", async () => {
  const valid = { baseAmount: "100", currencyCode: "XOF", revision: null };
  for (const body of [
    null,
    {},
    { ...valid, baseAmount: 100 },
    { ...valid, baseAmount: "-1" },
    {
      ...valid,
      revision: {
        version: 1,
        currencyCode: "XOF",
        allocations: [{ category: "Maison", amount: "99" }],
      },
    },
    {
      ...valid,
      revision: {
        version: 1,
        currencyCode: "XOF",
        allocations: [
          { category: "Maison", amount: "50" },
          { category: "maison", amount: "50" },
        ],
      },
    },
  ]) {
    await assert.rejects(getAnalyticalSplitContext(session, "tx", payload(body)));
  }
});

void test("conflicts and non-JSON server errors have safe actionable client messages", async () => {
  await assert.rejects(
    getAnalyticalSplitContext(session, "tx", () =>
      Promise.resolve(new Response("<html>internal details</html>", { status: 409 })),
    ),
    (error: unknown) =>
      error instanceof AnalyticalSplitApiError &&
      error.status === 409 &&
      !error.message.includes("internal"),
  );
});

void test("an invalid save response cannot be presented as confirmed success", async () => {
  for (const body of [null, {}, [], [{ category: "Maison", amount: "99", currencyCode: "XOF" }]]) {
    await assert.rejects(
      replaceAnalyticalSplit(
        session,
        "tx",
        "XOF",
        [{ category: "Maison", amount: "100" }],
        0,
        payload(body),
      ),
      /non confirmé/,
    );
  }
});
