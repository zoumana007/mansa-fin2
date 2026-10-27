import assert from "node:assert/strict";
import test from "node:test";
import { BudgetAlertProcessor } from "../src/budget/budget-alert.processor.js";
import { validateEnvironment } from "../src/config/environment.js";

void test("budget reconciliation paginates active sources and isolates one failed item without retrying payments", async () => {
  const rows = Array.from({ length: 205 }, (_, index) => ({
    id: String(index).padStart(4, "0"),
    ownerUserId: `owner-${String(index)}`,
  }));
  const seen: string[] = [];
  const cursors: (string | undefined)[] = [];
  const processor = new BudgetAlertProcessor(
    {
      clientBudget: {
        findFirst: (query: unknown) => {
          assert.deepEqual(query, {
            where: { status: "ACTIVE" },
            orderBy: { id: "desc" },
            select: { id: true },
          });
          return Promise.resolve({ id: "0204" });
        },
        findMany: (query: {
          where: { status: string; id: { gt?: string; lte: string } };
          take: number;
          select: unknown;
        }) => {
          assert.equal(query.where.status, "ACTIVE");
          assert.equal(query.where.id.lte, "0204");
          assert.equal(query.take, 100);
          assert.deepEqual(query.select, { id: true, ownerUserId: true });
          const { gt } = query.where.id;
          cursors.push(gt);
          return Promise.resolve(
            rows.filter((row) => gt === undefined || row.id > gt).slice(0, 100),
          );
        },
      },
    } as never,
    {
      notifyBudgetUsage: (userId: string, budgetId: string) => {
        assert.equal(userId, `owner-${String(Number(budgetId))}`);
        seen.push(budgetId);
        if (budgetId === "0003") throw Error("private failure details");
        return Promise.resolve();
      },
    } as never,
  );
  assert.deepEqual(await processor.reconcile(), { processed: 204, failed: 1 });
  assert.deepEqual(
    seen,
    rows.map((row) => row.id),
  );
  assert.deepEqual(cursors, [undefined, "0099", "0199"]);
});

void test("empty and exact-page reconciliation terminate without unbounded reads", async () => {
  const empty = new BudgetAlertProcessor(
    { clientBudget: { findFirst: () => Promise.resolve(null) } } as never,
    {} as never,
  );
  assert.deepEqual(await empty.reconcile(), { processed: 0, failed: 0 });
  let pages = 0;
  const processor = new BudgetAlertProcessor(
    {
      clientBudget: {
        findFirst: () => Promise.resolve({ id: "0099" }),
        findMany: () =>
          Promise.resolve(
            pages++ === 0
              ? Array.from({ length: 100 }, (_, index) => ({
                  id: String(index).padStart(4, "0"),
                  ownerUserId: "owner",
                }))
              : [],
          ),
      },
    } as never,
    { notifyBudgetUsage: () => Promise.resolve() } as never,
  );
  assert.deepEqual(await processor.reconcile(), { processed: 100, failed: 0 });
  assert.equal(pages, 2);
});

void test("scheduled reconciliation is opt-in and does not overlap within an instance", async (t) => {
  const previous = process.env.MANSA_BUDGET_ALERT_SWEEP_ENABLED;
  t.after(() => {
    if (previous === undefined) delete process.env.MANSA_BUDGET_ALERT_SWEEP_ENABLED;
    else process.env.MANSA_BUDGET_ALERT_SWEEP_ENABLED = previous;
  });
  let calls = 0;
  let release: () => void = () => {
    throw Error("not started");
  };
  const processor = new BudgetAlertProcessor(
    {
      clientBudget: {
        findFirst: () => {
          calls++;
          return new Promise((resolve) => {
            release = () => {
              resolve(null);
            };
          });
        },
      },
    } as never,
    {} as never,
  );
  delete process.env.MANSA_BUDGET_ALERT_SWEEP_ENABLED;
  await processor.execute();
  assert.equal(calls, 0);
  process.env.MANSA_BUDGET_ALERT_SWEEP_ENABLED = "true";
  const first = processor.execute();
  await processor.execute();
  assert.equal(calls, 1);
  release();
  await first;
  const second = processor.execute();
  assert.equal(calls, 2);
  release();
  await second;
});

void test("invalid Budget sweep activation values fail before other environment processing", () => {
  for (const value of [true, 1, "yes", "TRUE", ""])
    assert.throws(
      () => validateEnvironment({ MANSA_BUDGET_ALERT_SWEEP_ENABLED: value }),
      /MANSA_BUDGET_ALERT_SWEEP_ENABLED/,
    );
});
