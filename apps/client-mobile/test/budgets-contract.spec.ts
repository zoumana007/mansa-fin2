import assert from "node:assert/strict";
import test from "node:test";
import {
  parseClientBudget,
  parseClientBudgets,
  parseClientBudgetUsage,
} from "../src/api/budgets-contract";
import {
  listClientBudgets,
  getClientBudgetUsage,
  createClientBudget,
  updateClientBudgetStatus,
} from "../src/api/budgets";
import { DocumentRequestTimeoutError } from "../src/api/document-request-deadline";
const session = {
  apiBaseUrl: "https://api.test",
  accessToken: "secret-token",
  payerWalletId: "wallet",
};
const budget = {
  id: "budget",
  walletId: "wallet",
  title: "Transport",
  scope: "CATEGORY" as const,
  scopeValue: "transport",
  currencyCode: "XOF",
  limitAmount: "9007199254740993",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
  status: "ACTIVE" as const,
};
const input = {
  title: budget.title,
  scope: budget.scope,
  scopeValue: budget.scopeValue,
  walletId: budget.walletId,
  currencyCode: budget.currencyCode,
  limitAmount: budget.limitAmount,
  periodStart: budget.periodStart,
  periodEnd: budget.periodEnd,
};
const reply =
  (value: unknown): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(value)));
void test("a fresh budget read returns the saved limit even if the usage endpoint fails", async () => {
  let saved: typeof budget | undefined;
  const fetcher: typeof fetch = (url, init) => {
    assert.equal(typeof url, "string");
    if ((url as string).endsWith("/usage"))
      return Promise.resolve(new Response(null, { status: 503 }));
    if (init?.method === "POST") {
      assert.equal(typeof init.body, "string");
      assert.partialDeepStrictEqual(JSON.parse(init.body as string), {
        limitAmount: budget.limitAmount,
      });
      saved = budget;
      return reply(saved)(url);
    }
    return reply(saved === undefined ? [] : [saved])(url);
  };
  await createClientBudget(session, input, fetcher);
  const [list, usage] = await Promise.allSettled([
    listClientBudgets({ ...session }, fetcher),
    getClientBudgetUsage(session, fetcher),
  ]);
  assert.deepEqual(list, { status: "fulfilled", value: [budget] });
  assert.equal(usage.status, "rejected");
});
void test("budget projection retains exact money and dates, discards internal fields, rejects unsafe render values", () => {
  assert.deepEqual(
    parseClientBudgets([{ ...budget, ownerUserId: "private", privateHash: "private" }]),
    [budget],
  );
  for (const changed of [
    { limitAmount: Number("9007199254740993") },
    { limitAmount: "1.5" },
    { limitAmount: "-1" },
    { limitAmount: "0" },
    { periodStart: "invalid" },
    { periodEnd: budget.periodStart },
    { currencyCode: "xof" },
    { status: "NEW" },
    { scope: "UNKNOWN" },
    { title: "" },
  ])
    assert.throws(() => parseClientBudget({ ...budget, ...changed }), /invalide/);
  assert.throws(() => parseClientBudgets([budget, budget]), /invalide/);
  assert.throws(() => parseClientBudgets({}), /invalide/);
  assert.equal(parseClientBudget({ ...budget, walletId: null, scopeValue: null }).walletId, null);
});
void test("usage conserves exact spending and remaining amounts; malformed or inconsistent summaries are rejected", () => {
  const usage = {
    budgetId: budget.id,
    limitAmount: budget.limitAmount,
    spentAmount: "1",
    remainingAmount: "9007199254740992",
    exceeded: false,
  };
  assert.deepEqual(parseClientBudgetUsage([usage]), [usage]);
  assert.equal(
    parseClientBudgetUsage([
      { ...usage, spentAmount: "9007199254740994", remainingAmount: "0", exceeded: true },
    ])[0]?.exceeded,
    true,
  );
  for (const changed of [
    { spentAmount: "1.5" },
    { remainingAmount: "5" },
    { exceeded: true },
    { exceeded: "false" },
    { limitAmount: "0" },
  ])
    assert.throws(() => parseClientBudgetUsage([{ ...usage, ...changed }]), /invalide/);
  assert.throws(() => parseClientBudgetUsage([usage, usage]), /invalide/);
});
void test("all budget requests use authenticated private transport without redirects or server error leakage", async () => {
  const calls: RequestInit[] = [];
  const fetcher: typeof fetch = (_url, init) => {
    assert.ok(init);
    calls.push(init);
    return Promise.resolve(new Response(JSON.stringify([])));
  };
  await listClientBudgets(session, fetcher);
  await getClientBudgetUsage(session, fetcher);
  for (const call of calls) {
    assert.equal(call.cache, "no-store");
    assert.equal(call.redirect, "error");
    assert.ok(call.signal instanceof AbortSignal);
    assert.equal(new Headers(call.headers).get("authorization"), `Bearer ${session.accessToken}`);
  }
  for (const apiBaseUrl of [
    "http://remote.test",
    "https://user:password@api.test",
    "https://api.test?token=secret",
    "https://api.test#fragment",
  ]) {
    let sent = false;
    await assert.rejects(
      listClientBudgets({ ...session, apiBaseUrl }, () => {
        sent = true;
        return Promise.resolve(new Response("[]"));
      }),
    );
    assert.equal(sent, false);
  }
  for (const status of [400, 401, 403, 404, 409, 422, 500])
    await assert.rejects(
      listClientBudgets(session, () =>
        Promise.resolve(new Response("private-backend-secret", { status })),
      ),
      (error: unknown) =>
        error instanceof Error && !error.message.includes("private-backend-secret"),
    );
  await assert.rejects(
    listClientBudgets(session, () => Promise.resolve(new Response("not-json"))),
    /Réponse illisible/,
  );
});
void test("creation requires a complete matching confirmation and sends no caller-injected internal fields", async () => {
  let sent: unknown;
  const fetcher: typeof fetch = (_url, init) => {
    assert.ok(init);
    assert.equal(typeof init.body, "string");
    sent = JSON.parse(init.body as string);
    return Promise.resolve(new Response(JSON.stringify(budget)));
  };
  assert.deepEqual(
    await createClientBudget(
      session,
      {
        ...input,
        title: " Transport ",
        countryCode: "ML",
        ownerUserId: "injected",
      } as typeof input,
      fetcher,
    ),
    budget,
  );
  assert.deepEqual(sent, input);
  for (const changed of [
    { id: undefined },
    { walletId: "other" },
    { currencyCode: "EUR" },
    { limitAmount: "9007199254740992" },
    { scopeValue: "other" },
    { status: "PAUSED" },
    { periodEnd: "2027-03-01T00:00:00.000Z" },
  ])
    await assert.rejects(createClientBudget(session, input, reply({ ...budget, ...changed })));
  await assert.rejects(createClientBudget(session, input, reply([])));
});
void test("invalid creation inputs are stopped before sending; period-only creation omits optional null scope", async () => {
  for (const changed of [
    { limitAmount: "9223372036854775808" },
    { limitAmount: "1.2" },
    { scopeValue: "" },
    { title: "x".repeat(121) },
    { periodEnd: "bad" },
  ]) {
    let calls = 0;
    await assert.rejects(
      createClientBudget(session, { ...input, ...changed }, () => {
        calls++;
        return Promise.resolve(new Response("{}"));
      }),
    );
    assert.equal(calls, 0);
  }
  const period = {
    title: input.title,
    scope: "PERIOD" as const,
    walletId: input.walletId,
    currencyCode: input.currencyCode,
    limitAmount: input.limitAmount,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
  };
  await createClientBudget(session, period, (_url, init) => {
    assert.ok(init);
    assert.equal(typeof init.body, "string");
    assert.ok(!Object.hasOwn(JSON.parse(init.body as string) as object, "scopeValue"));
    return Promise.resolve(
      new Response(JSON.stringify({ ...budget, scope: "PERIOD", scopeValue: null })),
    );
  });
});
void test("status changes must confirm the same budget and requested state", async () => {
  assert.equal(
    (
      await updateClientBudgetStatus(
        session,
        budget.id,
        "PAUSED",
        reply({ ...budget, status: "PAUSED" }),
      )
    ).status,
    "PAUSED",
  );
  for (const changed of [{ id: "other", status: "PAUSED" }, { status: "ACTIVE" }])
    await assert.rejects(
      updateClientBudgetStatus(session, budget.id, "PAUSED", reply({ ...budget, ...changed })),
      /pas confirmée/,
    );
});
void test("budget reads and writes stop waiting on stalled headers or bodies without retrying", async () => {
  for (const body of [false, true]) {
    let signal: AbortSignal | null | undefined;
    let calls = 0;
    const fetcher: typeof fetch = (_url, init) => {
      calls++;
      signal = init?.signal;
      if (!body) return new Promise<Response>(() => undefined);
      const response = new Response("{}");
      response.json = () => new Promise<never>(() => undefined);
      return Promise.resolve(response);
    };
    await assert.rejects(listClientBudgets(session, fetcher, 5), DocumentRequestTimeoutError);
    assert.equal(signal?.aborted, true);
    assert.equal(calls, 1);
    await assert.rejects(
      createClientBudget(session, input, fetcher, 5),
      DocumentRequestTimeoutError,
    );
    assert.equal(calls, 2);
  }
});
