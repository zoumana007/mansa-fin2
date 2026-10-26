import assert from "node:assert/strict";
import test from "node:test";
import { getClientBudgetMerchants } from "../src/api/budgets.js";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet-a",
  accessToken: "private",
};
const id = "11111111-1111-4111-8111-111111111111";
const fetcher = (value: unknown) =>
  (() => Promise.resolve(new Response(JSON.stringify(value)))) as typeof fetch;

void test("merchant source transport is private, bounded and projects only ids and names", async () => {
  const page = await getClientBudgetMerchants(session, undefined, ((
    url: string,
    init: RequestInit,
  ) => {
    assert.equal(url, "https://api.mansa.test/v1/budgets/merchants/wallet-a");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal instanceof AbortSignal);
    assert.deepEqual(init.headers, { authorization: "Bearer private" });
    return Promise.resolve(
      new Response(
        JSON.stringify({
          walletId: "wallet-a",
          items: [{ id, name: "Épicerie", ownerUserId: "secret" }],
          nextCursor: null,
        }),
      ),
    );
  }) as typeof fetch);
  assert.deepEqual(page, { items: [{ id, name: "Épicerie" }], nextCursor: null });
});

void test("foreign wallets, malformed ids, duplicates and invalid pagination cannot enter the selector", async () => {
  for (const value of [
    { walletId: "foreign", items: [], nextCursor: null },
    { walletId: "wallet-a", items: [{ id: "free text", name: "Shop" }], nextCursor: null },
    {
      walletId: "wallet-a",
      items: [
        { id, name: "Shop" },
        { id, name: "Other" },
      ],
      nextCursor: null,
    },
    { walletId: "wallet-a", items: [], nextCursor: id },
  ])
    await assert.rejects(getClientBudgetMerchants(session, undefined, fetcher(value)));
  await assert.rejects(
    getClientBudgetMerchants(session, "invalid", () => {
      throw Error("must not fetch");
    }),
    /invalide/,
  );
});

void test("pagination sends the canonical cursor and rejects a repeated cursor", async () => {
  let url = "";
  await getClientBudgetMerchants(session, id, ((input: string) => {
    url = input;
    return Promise.resolve(
      new Response(JSON.stringify({ walletId: "wallet-a", items: [], nextCursor: null })),
    );
  }) as typeof fetch);
  assert.ok(url.endsWith(`?after=${id}`));
  const items = Array.from({ length: 100 }, (_, i) => ({
    id: `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`,
    name: "Shop",
  }));
  const last = items.at(-1);
  assert.ok(last);
  const cursor = last.id;
  await assert.rejects(
    getClientBudgetMerchants(
      session,
      cursor,
      fetcher({ walletId: "wallet-a", items, nextCursor: cursor }),
    ),
    /Pagination/,
  );
});

void test("a merchant response whose JSON never arrives remains deadline bounded", async () => {
  const stalled = (() =>
    Promise.resolve({
      ok: true,
      json: () =>
        new Promise<unknown>(() => {
          /* deliberately stalled response */
        }),
    })) as unknown as typeof fetch;
  await assert.rejects(getClientBudgetMerchants(session, undefined, stalled, 10));
});
