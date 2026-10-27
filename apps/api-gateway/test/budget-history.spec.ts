import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { BudgetService } from "../src/budget/budget.service.js";
import { budgetHistoryActions, budgetHistoryState } from "../src/budget/budget-history.js";

const enabled = {
  allowed: true,
  mode: "READ_ONLY",
  newOperationsEnabled: false,
  servicingEnabled: false,
};
const id = "44444444-4444-4444-8444-444444444444";
function fixture() {
  let visible = true,
    cursorVisible = true;
  const calls: unknown[] = [];
  const rows = budgetHistoryActions.map((action, i) => ({
    id: i === 0 ? id : `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`,
    action,
    createdAt: new Date("2027-01-01"),
    previousValue: { limitAmount: "9007199254740993", actorUserId: "secret" },
    newValue: { limitAmount: "9007199254740994", scopeValueHash: "secret", titleChanged: true },
  }));
  const database = {
    $executeRaw: (sql: TemplateStringsArray) => {
      assert.equal(sql.join(""), "SET TRANSACTION READ ONLY");
      return Promise.resolve(0);
    },
    clientBudget: {
      findFirst: ({ where }: { where: unknown }) => {
        assert.deepEqual(where, { id: "budget", ownerUserId: "owner" });
        return Promise.resolve(visible ? { id: "budget", currencyCode: "XOF" } : null);
      },
    },
    accessAudit: {
      findFirst: ({ where }: { where: Record<string, unknown> }) => {
        assert.equal(where.targetId, "budget");
        assert.equal(where.targetType, "client_budget");
        assert.deepEqual(where.action, { in: [...budgetHistoryActions] });
        return Promise.resolve(cursorVisible ? { id } : null);
      },
      findMany: (query: unknown) => {
        calls.push(query);
        return Promise.resolve(rows);
      },
    },
  };
  const decision = { ...enabled };
  const service = new BudgetService(
    {
      $transaction: (read: (db: unknown) => Promise<unknown>, options: unknown) => {
        assert.deepEqual(options, {
          isolationLevel: "RepeatableRead",
          maxWait: 5000,
          timeout: 15000,
        });
        return read(database);
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(decision) } as never,
  );
  return {
    service,
    calls,
    rows,
    decision,
    hide: () => {
      visible = false;
    },
    hideCursor: () => {
      cursorVisible = false;
    },
  };
}

void test("budget history reads six audited events privately in read-only mode without audit JSON or actor identifiers", async () => {
  const f = fixture();
  const page = await f.service.history("owner", "budget");
  assert.equal(page.items.length, 6);
  assert.equal(page.items[0]?.previous.limitAmount, "9007199254740993");
  assert.equal(page.items[0].current.limitAmount, "9007199254740994");
  assert.equal(JSON.stringify(page).includes("secret"), false);
  assert.equal(page.nextCursor, null);
  assert.deepEqual(f.calls[0], {
    where: {
      targetType: "client_budget",
      targetId: "budget",
      action: { in: [...budgetHistoryActions] },
    },
    select: { id: true, action: true, createdAt: true, previousValue: true, newValue: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 51,
  });
  f.rows.length = 0;
  assert.deepEqual((await f.service.history("owner", "budget")).items, []);
});

void test("history pagination is native, bounded and never accepts foreign or malformed cursors", async () => {
  const f = fixture();
  const seed = f.rows[0];
  assert.ok(seed);
  f.rows.splice(
    0,
    f.rows.length,
    ...Array.from({ length: 51 }, (_, i) => ({
      ...seed,
      id: `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`,
    })),
  );
  const page = await f.service.history("owner", "budget", id);
  assert.equal(page.items.length, 50);
  assert.equal(page.nextCursor, page.items.at(-1)?.id);
  assert.deepEqual((f.calls[0] as { cursor: unknown }).cursor, { id });
  f.hideCursor();
  await assert.rejects(f.service.history("owner", "budget", id));
  await assert.rejects(f.service.history("owner", "budget", "invalid"));
  assert.equal(f.calls.length, 1);
  f.hide();
  await assert.rejects(f.service.history("owner", "budget"));
  f.decision.allowed = false;
  await assert.rejects(f.service.history("owner", "budget"));
});

void test("historical projections keep only validated recorded fields, never reconstruct corrupt or missing evidence", () => {
  for (const value of [
    null,
    [],
    "invalid",
    {
      limitAmount: 100,
      scope: "bad",
      status: "bad",
      periodStart: "bad",
      thresholds: [10, 10],
      exceeded: "true",
      removedProjectLinks: -1,
    },
    {
      limitAmount: "9223372036854775808",
      thresholds: [1.5],
      periodEnd: "2027-02-30",
      removedProjectLinks: 1e20,
    },
  ])
    assert.deepEqual(budgetHistoryState(value), {});
  assert.deepEqual(
    budgetHistoryState({
      status: "ARCHIVED",
      scope: "PERIOD",
      periodStart: "2027-01-01T00:00:00.000Z",
      thresholds: [90, 50],
      exceeded: false,
      titleChanged: false,
      removedProjectLinks: 2,
      reason: "secret",
    }),
    {
      status: "ARCHIVED",
      scope: "PERIOD",
      periodStart: "2027-01-01T00:00:00.000Z",
      thresholds: [50, 90],
      exceeded: false,
      titleChanged: false,
      removedProjectLinks: 2,
    },
  );
});

void test("budget history route derives its owner from authentication and uses a private bounded query DTO", async () => {
  const source = await readFile(
    new URL("../src/budget/budget.controller.ts", import.meta.url),
    "utf8",
  );
  assert.ok(source.includes("@RequireAuthenticated()"));
  assert.match(
    source,
    /@Get\(":budgetId\/history"\)[\s\S]*?@Header\("Cache-Control", "private, no-store"\)/,
  );
  assert.ok(
    source.includes("this.budgets.history(request.authentication.userId, budgetId, query.after)"),
  );
});
