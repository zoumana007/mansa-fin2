import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  budgetHistoryLabels,
  getBudgetHistory,
  type BudgetHistoryItem,
} from "../src/api/budgets.js";
import { budgetHistoryDetails } from "../src/utils/budget-history.js";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "private",
};
const budget = { id: "budget", currencyCode: "XOF" };
const id = "44444444-4444-4444-8444-444444444444";
const item: BudgetHistoryItem = {
  id,
  action: "budget.settings.changed",
  occurredAt: "2027-01-15T12:00:00.000Z",
  previous: { limitAmount: "9007199254740993" },
  current: { limitAmount: "9007199254740994", titleChanged: true },
};
const page = {
  budgetId: budget.id,
  currencyCode: budget.currencyCode,
  calculatedAt: "2027-02-01T00:00:00.000Z",
  items: [item],
  nextCursor: null,
};
const response =
  (body: unknown): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body)));

void test("history requests are private and project only validated user-facing fields", async () => {
  const result = await getBudgetHistory(session, budget, undefined, (url, init) => {
    assert.ok(typeof url === "string" && url.endsWith("/v1/budgets/budget/history"));
    assert.equal(init?.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.deepEqual(init.headers, { authorization: "Bearer private" });
    return response({
      ...page,
      actorUserId: "secret",
      items: [
        { ...item, previous: { ...item.previous, scopeValueHash: "secret" }, reason: "secret" },
      ],
    })(url, init);
  });
  assert.deepEqual(result.items, [item]);
  assert.equal(JSON.stringify(result).includes("secret"), false);
  for (const action of Object.keys(budgetHistoryLabels)) {
    assert.equal(
      (
        await getBudgetHistory(
          session,
          budget,
          undefined,
          response({ ...page, items: [{ ...item, action }] }),
        )
      ).items[0]?.action,
      action,
    );
  }
});

void test("history validates identity, dates, actions, exact amounts and bounded continuation", async () => {
  for (const change of [
    { budgetId: "foreign" },
    { currencyCode: "EUR" },
    { calculatedAt: "bad" },
    { items: Array(51).fill(item) },
    { items: [item, item] },
    { nextCursor: id },
    ...[
      { action: "unknown" },
      { action: "constructor" },
      { id: "bad" },
      { occurredAt: "bad" },
      { previous: null },
      { current: { limitAmount: 100 } },
      { current: { limitAmount: "9223372036854775808" } },
      { current: { status: "invalid" } },
      { current: { scope: "invalid" } },
      { current: { periodStart: "bad" } },
      { current: { thresholds: [90, 90] } },
      { current: { thresholds: [101] } },
      { current: { exceeded: "false" } },
      { current: { removedProjectLinks: -1 } },
    ].map((change) => ({ items: [{ ...item, ...change }] })),
  ])
    await assert.rejects(
      getBudgetHistory(session, budget, undefined, response({ ...page, ...change })),
    );
  let sent = false;
  await assert.rejects(
    getBudgetHistory(session, budget, "bad", () => {
      sent = true;
      return response(page)("");
    }),
  );
  assert.equal(sent, false);
  const items = Array.from({ length: 50 }, (_, i) => ({
    ...item,
    id: `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`,
  }));
  const cursor = items.at(-1)?.id;
  assert.ok(cursor);
  assert.equal(
    (
      await getBudgetHistory(
        session,
        budget,
        undefined,
        response({ ...page, items, nextCursor: cursor }),
      )
    ).nextCursor,
    cursor,
  );
  await getBudgetHistory(session, budget, cursor, (url, init) => {
    assert.ok(typeof url === "string" && new URL(url).searchParams.get("after") === cursor);
    return response({ ...page, items: [] })(url, init);
  });
  await assert.rejects(
    getBudgetHistory(session, budget, cursor, response({ ...page, items, nextCursor: cursor })),
  );
});

void test("history transport is deadline bounded and never exposes raw backend errors", async () => {
  await assert.rejects(
    getBudgetHistory(
      session,
      budget,
      undefined,
      () =>
        new Promise(() => {
          /* Deliberately stalled transport: deadline must settle the request. */
        }),
      5,
    ),
  );
  await assert.rejects(
    getBudgetHistory(session, budget, undefined, () =>
      Promise.resolve(new Response("private backend detail", { status: 500 })),
    ),
    (error: Error) => !error.message.includes("private backend detail"),
  );
});

void test("history copy preserves exact money and distinguishes changes from financial movements", () => {
  const lines = budgetHistoryDetails(item, "XOF");
  assert.ok(lines[0]?.replace(/\s/g, "").includes("9007199254740993"));
  assert.ok(lines[0]?.replace(/\s/g, "").includes("9007199254740994"));
  assert.ok(lines.some((line) => line.includes("ancien nom n’est pas conservé")));
  const event: BudgetHistoryItem = {
    ...item,
    previous: { status: "PAUSED", thresholds: [50], exceeded: true },
    current: { status: "ARCHIVED", thresholds: [], exceeded: false, removedProjectLinks: 2 },
  };
  const text = budgetHistoryDetails(event, "XOF").join(" ");
  assert.ok(text.includes("En pause → Archivé"));
  assert.ok(text.includes("Désactivés"));
  assert.ok(text.includes("Activée → Désactivée"));
  assert.ok(text.includes("2 affectation(s)"));
  assert.deepEqual(budgetHistoryDetails({ ...item, previous: {}, current: {} }, "XOF"), []);
});

void test("history has a dedicated lazy surface, stale response gate, empty state and pagination", async () => {
  const component = await readFile(
    new URL("../src/components/BudgetHistory.tsx", import.meta.url),
    "utf8",
  );
  const screen = await readFile(
    new URL("../src/screens/BudgetsScreen.tsx", import.meta.url),
    "utf8",
  );
  for (const expected of [
    'gate.begin("list")',
    "gate.invalidate()",
    "if (!current()) return",
    "Aucune modification enregistrée.",
    "Voir les précédentes",
    "Ce journal n’est pas un relevé de compte.",
    "budgetHistoryDetails(item, budget.currencyCode)",
  ])
    assert.ok(component.includes(expected), expected);
  assert.ok(screen.includes("historyBudget === null ? null"));
  assert.ok(screen.includes("setHistoryBudget(budget)"));
  assert.ok(!component.includes("setBudgetSettings"));
});
