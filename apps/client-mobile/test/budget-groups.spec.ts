import assert from "node:assert/strict";
import test from "node:test";
import { getClientBudgetGroups } from "../src/api/budgets.js";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "private",
};
const id = "11111111-1111-4111-8111-111111111111";
const response = (value: unknown) =>
  (() => Promise.resolve(new Response(JSON.stringify(value)))) as typeof fetch;

void test("group budget source API uses bounded private transport and excludes other members' data", async () => {
  const result = await getClientBudgetGroups(session, undefined, ((
    url: string,
    init: RequestInit,
  ) => {
    assert.equal(url, "https://api.mansa.test/v1/budgets/groups/wallet");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal instanceof AbortSignal);
    assert.deepEqual(init.headers, { authorization: "Bearer private" });
    return Promise.resolve(
      new Response(
        JSON.stringify({
          walletId: "wallet",
          items: [{ id, name: "Voyage", members: ["private"] }],
          nextCursor: null,
        }),
      ),
    );
  }) as typeof fetch);
  assert.deepEqual(result, { items: [{ id, name: "Voyage" }], nextCursor: null });
});

void test("group source contracts reject foreign-wallet, malformed, duplicate and oversized-name data", async () => {
  for (const value of [
    { walletId: "other", items: [], nextCursor: null },
    { walletId: "wallet", items: [{ id: "group-name", name: "Voyage" }], nextCursor: null },
    { walletId: "wallet", items: [{ id, name: "x".repeat(81) }], nextCursor: null },
    {
      walletId: "wallet",
      items: [
        { id, name: "Voyage" },
        { id, name: "Autre" },
      ],
      nextCursor: null,
    },
    { walletId: "wallet", items: [], nextCursor: id },
  ])
    await assert.rejects(getClientBudgetGroups(session, undefined, response(value)));
});

void test("group pagination and slow JSON use the same validated bounded transport as merchant sources", async () => {
  await getClientBudgetGroups(session, id, ((url: string) => {
    assert.ok(url.endsWith(`?after=${id}`));
    return Promise.resolve(
      new Response(JSON.stringify({ walletId: "wallet", items: [], nextCursor: null })),
    );
  }) as typeof fetch);
  const stalled = (() =>
    Promise.resolve({
      ok: true,
      json: () =>
        new Promise<unknown>(() => {
          /* deliberately stalled */
        }),
    })) as unknown as typeof fetch;
  await assert.rejects(getClientBudgetGroups(session, undefined, stalled, 10));
});
