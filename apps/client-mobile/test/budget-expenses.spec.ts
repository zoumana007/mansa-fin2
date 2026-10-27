import assert from "node:assert/strict";
import test from "node:test";
import { getBudgetExpenses, type ClientBudget } from "../src/api/budgets.js";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "private",
};
const id = "44444444-4444-4444-8444-444444444444";
const budget: ClientBudget = {
  id: "budget",
  title: "Transport",
  scope: "CATEGORY",
  scopeValue: "transport",
  walletId: "wallet",
  currencyCode: "XOF",
  limitAmount: "100",
  status: "ARCHIVED",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-01-31T23:59:59.999Z",
};
const item = {
  transactionId: id,
  description: "Trajet",
  effectiveAt: "2027-01-15T12:00:00.000Z",
  amount: "0",
  exactAmount: { version: 1, unit: "MINOR_UNIT", numerator: "1", denominator: "2" },
};
const page = {
  budgetId: budget.id,
  walletId: budget.walletId,
  currencyCode: budget.currencyCode,
  scope: budget.scope,
  scopeValue: budget.scopeValue,
  periodStart: budget.periodStart,
  periodEnd: budget.periodEnd,
  revision: 3,
  calculatedAt: "2027-02-01T00:00:00.000Z",
  scannedCount: 1,
  items: [item],
  nextCursor: null,
};
const response =
  (body: unknown): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body)));

void test("budget expense drilldown is private, exact and supports archived budgets", async () => {
  const result = await getBudgetExpenses(session, budget, undefined, undefined, (url, init) => {
    assert.ok(typeof url === "string" && url.endsWith("/v1/budgets/budget/expenses"));
    assert.equal(init?.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.deepEqual(init.headers, { authorization: "Bearer private" });
    return Promise.resolve(new Response(JSON.stringify({ ...page, secret: "must not leak" })));
  });
  assert.deepEqual(result.items, [item]);
  assert.equal("secret" in result, false);
});

void test("budget expense pagination accepts empty scanned chunks but binds continuation to revision", async () => {
  const result = await getBudgetExpenses(
    session,
    budget,
    undefined,
    undefined,
    response({ ...page, scannedCount: 50, items: [], nextCursor: id }),
  );
  assert.equal(result.nextCursor, id);
  assert.equal(result.items.length, 0);
  await assert.rejects(getBudgetExpenses(session, budget, id, undefined, response(page)));
  await assert.rejects(getBudgetExpenses(session, budget, id, 2, response(page)));
  const next = await getBudgetExpenses(
    session,
    budget,
    id,
    3,
    response({ ...page, items: [], scannedCount: 0 }),
  );
  assert.equal(next.revision, 3);
});

void test("budget expenses reject mixed sources, duplicated rows, unsupported sources and inexact money", async () => {
  for (const change of [
    { walletId: "foreign" },
    { scopeValue: "other" },
    { scope: "PERIOD" },
    { revision: -1 },
    { scannedCount: 51 },
    { scannedCount: 0 },
    { items: [item, item], scannedCount: 2 },
    { items: [{ ...item, amount: "1" }] },
    { items: [{ ...item, effectiveAt: "2026-12-31T00:00:00.000Z" }] },
    { nextCursor: id },
  ])
    await assert.rejects(
      getBudgetExpenses(session, budget, undefined, undefined, response({ ...page, ...change })),
    );
  for (const scope of ["CARD", "COUNTRY"] as const)
    await assert.rejects(
      getBudgetExpenses(session, { ...budget, scope }, undefined, undefined, response(page)),
    );
});
