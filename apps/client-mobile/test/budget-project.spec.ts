import assert from "node:assert/strict";
import test from "node:test";
import {
  getClientBudgetProjects,
  getBudgetProjectTransactions,
  setBudgetProjectTransaction,
  type ClientBudget,
} from "../src/api/budgets.js";
const budgetId = "33333333-3333-4333-8333-333333333333";
const transactionId = "44444444-4444-4444-8444-444444444444";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "private",
};
const budget: ClientBudget = {
  id: budgetId,
  title: "Projet",
  scope: "PROJECT",
  scopeValue: "22222222-2222-4222-8222-222222222222",
  walletId: "wallet",
  currencyCode: "XOF",
  limitAmount: "100",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
  status: "ACTIVE",
};
const item = {
  transactionId,
  description: "Dépense",
  effectiveAt: "2027-01-15T12:00:00.000Z",
  amount: "0",
  exactAmount: { version: 1, unit: "MINOR_UNIT", numerator: "1", denominator: "2" },
  selected: false,
};
const page = {
  budgetId,
  walletId: "wallet",
  currencyCode: "XOF",
  editable: true,
  canAttach: true,
  canDetach: true,
  items: [item],
  nextCursor: null,
};
const response = (value: unknown) =>
  (() => Promise.resolve(new Response(JSON.stringify(value)))) as typeof fetch;

void test("project source selection reuses private validated pagination without declared project money", async () => {
  const result = await getClientBudgetProjects(session, undefined, ((
    url: string,
    init: RequestInit,
  ) => {
    assert.ok(url.endsWith("/v1/budgets/projects/wallet"));
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    return Promise.resolve(
      new Response(
        JSON.stringify({
          walletId: "wallet",
          items: [{ id: budget.scopeValue, name: "Projet", currentAmount: "9000" }],
          nextCursor: null,
        }),
      ),
    );
  }) as typeof fetch);
  assert.deepEqual(result.items, [{ id: budget.scopeValue, name: "Projet" }]);
  await assert.rejects(
    getClientBudgetProjects(
      session,
      undefined,
      response({
        walletId: "wallet",
        items: [{ id: budget.scopeValue, name: "x".repeat(151) }],
        nextCursor: null,
      }),
    ),
  );
});

void test("eligible project transactions preserve exact positive fractional spending and minimize fields", async () => {
  const result = await getBudgetProjectTransactions(session, budget, undefined, ((
    url: string,
    init: RequestInit,
  ) => {
    assert.ok(url.endsWith(`/v1/budgets/${budgetId}/project-transactions`));
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.deepEqual(init.headers, { authorization: "Bearer private" });
    return Promise.resolve(
      new Response(
        JSON.stringify({
          ...page,
          items: [
            {
              ...item,
              linkedByUserId: "secret",
              exactAmount: { ...item.exactAmount, private: true },
            },
          ],
        }),
      ),
    );
  }) as typeof fetch);
  assert.deepEqual(result, {
    items: [item],
    editable: true,
    nextCursor: null,
    canAttach: true,
    canDetach: true,
  });
  assert.ok(!JSON.stringify(result).includes("secret"));
});

void test("project continuation retains every distinct ID sharing one displayed millisecond and sends only the UUID cursor", async () => {
  const items = Array.from({ length: 52 }, (_, index) => ({
    ...item,
    transactionId: `44444444-4444-4444-8444-${String(200 - index).padStart(12, "0")}`,
  }));
  const cursor = items[49]?.transactionId;
  assert.ok(cursor);
  const first = await getBudgetProjectTransactions(
    session,
    budget,
    undefined,
    response({ ...page, items: items.slice(0, 50), nextCursor: cursor }),
  );
  const next = await getBudgetProjectTransactions(session, budget, first.nextCursor ?? undefined, ((
    url: string,
    init: RequestInit,
  ) => {
    const requested = new URL(url);
    assert.equal(requested.searchParams.get("after"), cursor);
    assert.equal(requested.searchParams.size, 1);
    assert.equal(init.body, undefined);
    assert.equal(init.cache, "no-store");
    return response({ ...page, items: items.slice(50), nextCursor: null })(url, init);
  }) as typeof fetch);
  assert.deepEqual(
    [...first.items, ...next.items].map((entry) => entry.transactionId),
    items.map((entry) => entry.transactionId),
  );
  assert.equal(next.nextCursor, null);
});

void test("project actions fail closed when detailed Control permissions are absent or inconsistent", async () => {
  const legacy = await getBudgetProjectTransactions(
    session,
    budget,
    undefined,
    response({ ...page, canAttach: undefined, canDetach: undefined }),
  );
  assert.equal(legacy.canAttach, false);
  assert.equal(legacy.canDetach, false);
  const servicing = await getBudgetProjectTransactions(
    session,
    budget,
    undefined,
    response({ ...page, canAttach: false, canDetach: true }),
  );
  assert.equal(servicing.canAttach, false);
  assert.equal(servicing.canDetach, true);
  await assert.rejects(
    getBudgetProjectTransactions(
      session,
      budget,
      undefined,
      response({ ...page, editable: false }),
    ),
  );
});

void test("candidate contracts reject foreign context, invalid amounts, dates, identities and cursors", async () => {
  for (const value of [
    { ...page, budgetId: "foreign" },
    { ...page, walletId: "foreign" },
    { ...page, currencyCode: "EUR" },
    { ...page, items: [{ ...item, amount: "1" }] },
    { ...page, items: [{ ...item, exactAmount: { ...item.exactAmount, numerator: "-1" } }] },
    { ...page, items: [{ ...item, effectiveAt: "2028-01-01T00:00:00.000Z" }] },
    { ...page, items: [item, item] },
    { ...page, nextCursor: transactionId },
  ])
    await assert.rejects(getBudgetProjectTransactions(session, budget, undefined, response(value)));
  await assert.rejects(
    getBudgetProjectTransactions(session, budget, transactionId, response(page)),
  );
});

void test("classification sends only the desired state and accepts only an identical confirmed identity/state", async () => {
  const result = await setBudgetProjectTransaction(session, budgetId, transactionId, true, ((
    url: string,
    init: RequestInit,
  ) => {
    assert.ok(url.endsWith(`/project-transactions/${transactionId}`));
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(init.body as string), { selected: true });
    return Promise.resolve(
      new Response(JSON.stringify({ budgetId, transactionId, selected: true })),
    );
  }) as typeof fetch);
  assert.equal(result.selected, true);
  for (const value of [
    { budgetId: "foreign", transactionId, selected: true },
    { budgetId, transactionId, selected: false },
  ])
    await assert.rejects(
      setBudgetProjectTransaction(session, budgetId, transactionId, true, response(value)),
      /non confirmée/,
    );
});

void test("classification and candidate body reads are deadline bounded; backend errors never become confirmation", async () => {
  const stalled = (() =>
    Promise.resolve({
      ok: true,
      json: () =>
        new Promise<unknown>(() => {
          /* stalled response */
        }),
    })) as unknown as typeof fetch;
  await assert.rejects(getBudgetProjectTransactions(session, budget, undefined, stalled, 10));
  await assert.rejects(
    setBudgetProjectTransaction(session, budgetId, transactionId, true, stalled, 10),
  );
  const rejected = (() =>
    Promise.resolve(new Response("private stack trace", { status: 409 }))) as typeof fetch;
  await assert.rejects(
    setBudgetProjectTransaction(session, budgetId, transactionId, true, rejected),
    (error: unknown) => error instanceof Error && !error.message.includes("stack trace"),
  );
});
