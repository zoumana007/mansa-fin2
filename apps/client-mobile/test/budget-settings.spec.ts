import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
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
  walletId: "wallet",
  scope: "CATEGORY" as const,
  scopeValue: "transport",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-01-31T23:59:59.999Z",
};
const response = (body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body)));
void test("scope edits normalize and confirm the exact source pair without changing wallet", async () => {
  const next = await setBudgetSettings(
    session,
    settings,
    { title: settings.title, limitAmount: "100", scope: "CATEGORY", scopeValue: " alimentation " },
    ((_url: string, init: RequestInit) => {
      assert.deepEqual(JSON.parse(init.body as string), {
        expectedRevision: 0,
        title: settings.title,
        limitAmount: "100",
        scope: "CATEGORY",
        scopeValue: "alimentation",
      });
      return response({ ...settings, scopeValue: "alimentation", revision: 1 })();
    }) as typeof fetch,
  );
  assert.equal(next.scopeValue, "alimentation");
  for (const input of [
    { scope: "PERIOD" as const },
    { scopeValue: "other" },
    { scope: "CATEGORY" as const, scopeValue: " " },
  ])
    await assert.rejects(
      setBudgetSettings(
        session,
        settings,
        { title: settings.title, limitAmount: "100", ...input },
        response(settings),
      ),
    );
});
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
    { periodStart: undefined },
    { periodEnd: "bad" },
    { periodEnd: settings.periodStart },
  ])
    await assert.rejects(
      getBudgetSettings(session, "budget", response({ ...settings, ...change })),
    );
});

void test("period changes send and confirm the exact pair of dates, never a partial or substituted period", async () => {
  const period = { periodStart: "2027-02-01T00:00:00.000Z", periodEnd: "2027-02-28T23:59:59.999Z" };
  const next = await setBudgetSettings(
    session,
    settings,
    { title: settings.title, limitAmount: settings.limitAmount, ...period },
    ((_url: string, init: RequestInit) => {
      assert.deepEqual(JSON.parse(init.body as string), {
        expectedRevision: 0,
        title: settings.title,
        limitAmount: settings.limitAmount,
        ...period,
      });
      return response({ ...settings, ...period, revision: 1 })();
    }) as typeof fetch,
  );
  assert.equal(next.periodEnd, period.periodEnd);
  await assert.rejects(
    setBudgetSettings(
      session,
      settings,
      { title: settings.title, limitAmount: settings.limitAmount, ...period },
      response({ ...settings, revision: 1 }),
    ),
    /non confirmée/,
  );
  let calls = 0;
  for (const invalid of [
    { periodStart: period.periodStart },
    { periodEnd: period.periodEnd },
    { periodStart: period.periodEnd, periodEnd: period.periodStart },
  ]) {
    await assert.rejects(
      setBudgetSettings(
        session,
        settings,
        { title: settings.title, limitAmount: settings.limitAmount, ...invalid },
        () => {
          calls++;
          return response(settings)();
        },
      ),
    );
  }
  assert.equal(calls, 0);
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

void test("the settings calendar preserves server timestamps until explicit edits and submits only confirmed dates", async () => {
  const source = await readFile(
    new URL("../src/components/BudgetSettings.tsx", import.meta.url),
    "utf8",
  );
  for (const required of [
    "<BudgetPeriodPicker",
    "periodStart: value.periodStart",
    "periodEnd: value.periodEnd",
    "periodStart: period.periodStart",
    "periodEnd: period.periodEnd",
    "disabled={disabled}",
    "if (!busy.current) setPeriod(next)",
    "setUncertain(true)",
    "if (saved && current()) await onChanged()",
  ])
    assert.ok(source.includes(required), required);
});
