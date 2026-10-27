import assert from "node:assert/strict";
import test from "node:test";
import { getBudgetAlertPreferences, setBudgetAlertPreferences } from "../src/api/budgets.js";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "secret",
};
const value = {
  budgetId: "budget",
  thresholds: [50, 75, 90, 100],
  exceeded: true,
  revision: 0,
  editable: true,
};
const response = (body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body)));

void test("budget alert reads are private, bounded and minimize server fields", async () => {
  const result = await getBudgetAlertPreferences(session, "budget", ((
    url: string,
    init: RequestInit,
  ) => {
    assert.ok(url.endsWith("/v1/budgets/budget/alerts"));
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.deepEqual(init.headers, { authorization: "Bearer secret" });
    return response({ ...value, actorUserId: "private" })();
  }) as typeof fetch);
  assert.deepEqual(result, value);
  for (const change of [
    { budgetId: "other" },
    { thresholds: [75, 50] },
    { thresholds: [50, 50] },
    { thresholds: [101] },
    { thresholds: [2.5] },
    { exceeded: "false" },
    { revision: -1 },
    { revision: 2147483648 },
    { editable: undefined },
  ])
    await assert.rejects(
      getBudgetAlertPreferences(session, "budget", response({ ...value, ...change })),
    );
});
void test("alert updates send only expected revision and normalized preferences and require matching confirmation", async () => {
  const input = { expectedRevision: 0, thresholds: [75, 33], exceeded: false };
  const next = { ...value, thresholds: [33, 75], exceeded: false, revision: 1 };
  assert.deepEqual(
    await setBudgetAlertPreferences(session, "budget", input, ((_: string, init: RequestInit) => {
      assert.equal(init.method, "POST");
      assert.deepEqual(JSON.parse(init.body as string), {
        expectedRevision: 0,
        thresholds: [33, 75],
        exceeded: false,
      });
      return response(next)();
    }) as typeof fetch),
    next,
  );
  await assert.rejects(
    setBudgetAlertPreferences(session, "budget", input, response(value)),
    /non confirmé/,
  );
  await assert.rejects(
    setBudgetAlertPreferences(session, "budget", { ...input, expectedRevision: 2 }, response(next)),
    /non confirmé/,
  );
  assert.deepEqual(
    await setBudgetAlertPreferences(
      session,
      "budget",
      { expectedRevision: 1, thresholds: [], exceeded: false },
      response({ ...next, thresholds: [], revision: 2 }),
    ),
    { ...next, thresholds: [], revision: 2 },
  );
});
void test("invalid settings fail before HTTP and uncertain errors never expose server messages", async () => {
  const never = (() => {
    throw new Error("must not call HTTP");
  }) as typeof fetch;
  await assert.rejects(
    setBudgetAlertPreferences(
      session,
      "budget",
      { expectedRevision: 0, thresholds: [50, 50], exceeded: true },
      never,
    ),
    /invalides/,
  );
  const conflict = (() =>
    Promise.resolve(new Response("private SQL details", { status: 409 }))) as typeof fetch;
  await assert.rejects(
    setBudgetAlertPreferences(
      session,
      "budget",
      { expectedRevision: 0, thresholds: [], exceeded: false },
      conflict,
    ),
    (error: unknown) => error instanceof Error && !error.message.includes("SQL"),
  );
  const slow = (() =>
    Promise.resolve({
      ok: true,
      json: () =>
        new Promise(() => {
          /* intentionally unresolved */
        }),
    })) as unknown as typeof fetch;
  await assert.rejects(getBudgetAlertPreferences(session, "budget", slow, 10));
});
