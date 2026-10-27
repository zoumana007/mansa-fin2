import assert from "node:assert/strict";
import test from "node:test";
import { getBudgetSettings, setBudgetSettings } from "../src/api/budgets.js";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "private",
};
const settings = {
  budgetId: "budget",
  title: "Voyage",
  limitAmount: "100",
  currencyCode: "XOF",
  revision: 0,
  editable: true,
};
const response = (body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body)));
void test("budget settings use private transport and reject mismatched or imprecise responses", async () => {
  const value = await getBudgetSettings(session, "budget", ((url: string, init: RequestInit) => {
    assert.ok(url.endsWith("/v1/budgets/budget/settings"));
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.deepEqual(init.headers, { authorization: "Bearer private" });
    return response({ ...settings, requestHash: "private" })();
  }) as typeof fetch);
  assert.deepEqual(value, settings);
  for (const change of [
    { budgetId: "foreign" },
    { title: " " },
    { limitAmount: 100 },
    { limitAmount: "9223372036854775808" },
    { revision: -1 },
    { editable: undefined },
  ])
    await assert.rejects(
      getBudgetSettings(session, "budget", response({ ...settings, ...change })),
    );
});
void test("budget settings update confirms exact intent and revision without sending a source or currency change", async () => {
  const next = { ...settings, title: "Études", limitAmount: "9007199254740993", revision: 1 };
  assert.deepEqual(
    await setBudgetSettings(
      session,
      settings,
      { title: " Études ", limitAmount: next.limitAmount },
      ((_: string, init: RequestInit) => {
        assert.deepEqual(JSON.parse(init.body as string), {
          expectedRevision: 0,
          title: "Études",
          limitAmount: next.limitAmount,
        });
        return response(next)();
      }) as typeof fetch,
    ),
    next,
  );
  await assert.rejects(
    setBudgetSettings(
      session,
      settings,
      { title: next.title, limitAmount: next.limitAmount },
      response({ ...next, currencyCode: "EUR" }),
    ),
    /non confirmée/,
  );
  await assert.rejects(
    setBudgetSettings(
      session,
      next,
      { title: next.title, limitAmount: next.limitAmount },
      response({ ...next, revision: 0 }),
    ),
    /non confirmée/,
  );
  await assert.rejects(
    setBudgetSettings(
      session,
      { ...settings, editable: false },
      { title: next.title, limitAmount: next.limitAmount },
    ),
    /consultation/,
  );
});
void test("uncertain settings responses are bounded and do not expose raw server errors", async () => {
  const slow = (() =>
    Promise.resolve({
      ok: true,
      json: () =>
        new Promise(() => {
          /* intentionally unresolved */
        }),
    })) as unknown as typeof fetch;
  await assert.rejects(getBudgetSettings(session, "budget", slow, 10));
  const failed = (() =>
    Promise.resolve(new Response("private SQL details", { status: 409 }))) as typeof fetch;
  await assert.rejects(
    setBudgetSettings(session, settings, { title: "Nouveau", limitAmount: "200" }, failed),
    (error: unknown) => error instanceof Error && !error.message.includes("SQL"),
  );
});
