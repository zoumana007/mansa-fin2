import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService, budgetAlertThreshold } from "../src/budget/budget.service.js";
import { BudgetService as UnitBudgetService } from "./support/budget-service.js";

function fixture() {
  let row = {
    id: "budget",
    status: "ACTIVE",
    alertThresholds: [50, 75, 90, 100],
    alertOnExceeded: true,
    alertRevision: 0,
  };
  const events: unknown[] = [];
  const decision = {
    allowed: true,
    mode: "ENABLED",
    servicingEnabled: true,
    newOperationsEnabled: true,
  };
  const database = {
    $queryRaw: (sql: TemplateStringsArray) =>
      Promise.resolve(sql.join("").includes("pg_trigger") ? [{ ready: true }] : [{ id: "budget" }]),
    clientBudget: {
      findFirst: (query: { where: unknown }) => {
        assert.deepEqual(query.where, { id: "budget", ownerUserId: "owner" });
        return Promise.resolve(row);
      },
      update: (query: { data: { alertThresholds: number[]; alertOnExceeded: boolean } }) => {
        row = { ...row, ...query.data, alertRevision: row.alertRevision + 1 };
        return Promise.resolve(row);
      },
    },
    accessAudit: {
      create: (input: unknown) => {
        events.push(input);
        return Promise.resolve({});
      },
    },
  };
  const service = new BudgetService(
    {
      ...database,
      $transaction: (write: (db: unknown) => Promise<unknown>) => write(database),
    } as never,
    { evaluateForClient: () => Promise.resolve(decision) } as never,
  );
  return {
    service,
    events,
    decision,
    row: () => row,
    archive: () => {
      row.status = "ARCHIVED";
    },
  };
}

void test("budget alert preferences are owner scoped, minimized and default preserving", async () => {
  const f = fixture();
  assert.deepEqual(await f.service.alertPreferences("owner", "budget"), {
    budgetId: "budget",
    thresholds: [50, 75, 90, 100],
    exceeded: true,
    revision: 0,
    editable: true,
  });
  f.decision.mode = "READ_ONLY";
  assert.equal((await f.service.alertPreferences("owner", "budget")).editable, false);
  f.decision.allowed = false;
  await assert.rejects(f.service.alertPreferences("owner", "budget"), /capability/);
});
void test("custom alert settings increment revision once, normalize ordering and audit atomically", async () => {
  const f = fixture();
  const input = { expectedRevision: 0, thresholds: [90, 33], exceeded: false };
  const changed = await f.service.updateAlertPreferences("owner", "budget", input);
  assert.deepEqual(changed, {
    budgetId: "budget",
    thresholds: [33, 90],
    exceeded: false,
    revision: 1,
    editable: true,
  });
  assert.equal(f.events.length, 1);
  assert.deepEqual(f.events[0], {
    data: {
      actorUserId: "owner",
      targetType: "client_budget",
      targetId: "budget",
      action: "budget.alerts.changed",
      previousValue: { thresholds: [50, 75, 90, 100], exceeded: true, revision: 0 },
      newValue: { thresholds: [33, 90], exceeded: false, revision: 1 },
    },
  });
  assert.deepEqual(await f.service.updateAlertPreferences("owner", "budget", input), changed);
  assert.equal(f.events.length, 1);
  await assert.rejects(
    f.service.updateAlertPreferences("owner", "budget", { ...input, thresholds: [75] }),
    /concurrently/,
  );
  assert.equal(f.events.length, 1);
});
void test("invalid alert settings, read-only mode and archived budgets cannot change preferences", async () => {
  const invalid = new BudgetService({} as never, {} as never);
  const input = { expectedRevision: 0, thresholds: [75], exceeded: false };
  for (const changed of [
    { thresholds: [0] },
    { thresholds: [101] },
    { thresholds: [50.5] },
    { thresholds: [50, 50] },
    { expectedRevision: -1 },
    { expectedRevision: 2147483648 },
    { exceeded: "false" },
  ])
    await assert.rejects(
      invalid.updateAlertPreferences("owner", "budget", { ...input, ...changed } as never),
      /Invalid/,
    );
  const f = fixture();
  f.decision.mode = "READ_ONLY";
  await assert.rejects(f.service.updateAlertPreferences("owner", "budget", input), /capability/);
  f.decision.mode = "SERVICING_ONLY";
  f.decision.servicingEnabled = false;
  await assert.rejects(f.service.updateAlertPreferences("owner", "budget", input), /capability/);
  f.decision.servicingEnabled = true;
  assert.equal((await f.service.updateAlertPreferences("owner", "budget", input)).revision, 1);
  f.archive();
  await assert.rejects(
    f.service.updateAlertPreferences("owner", "budget", {
      ...input,
      expectedRevision: 1,
      thresholds: [],
    }),
    /cannot change/,
  );
  assert.equal(f.events.length, 1);
});
void test("configured thresholds use exact comparison and can disable every budget alert", () => {
  assert.equal(
    budgetAlertThreshold(3299n, 10000n, { thresholds: [33, 90], exceeded: false }),
    null,
  );
  assert.equal(
    budgetAlertThreshold(3300n, 10000n, { thresholds: [90, 33], exceeded: false }),
    "33",
  );
  assert.equal(budgetAlertThreshold(10001n, 10000n, { thresholds: [], exceeded: false }), null);
  assert.equal(
    budgetAlertThreshold(10001n, 10000n, { thresholds: [], exceeded: true }),
    "EXCEEDED",
  );
  assert.equal(budgetAlertThreshold(10001n, 10000n, { thresholds: [100], exceeded: false }), "100");
  const large = 100000000000000000000000000000n;
  assert.equal(
    budgetAlertThreshold(large - 1n, large, { thresholds: [100], exceeded: false }),
    null,
  );
});

void test("notification emission uses saved preferences and revision without reviving disabled alerts", async () => {
  const notifications: { idempotencyKey: string; metadata: unknown }[] = [];
  let thresholds: number[] = [33, 75];
  const row = {
    id: "budget",
    walletId: "wallet",
    title: "Budget",
    scope: "CATEGORY",
    scopeValue: "Transport",
    currencyCode: "XOF",
    limitAmount: 100n,
    periodStart: new Date("2027-01-01"),
    periodEnd: new Date("2027-02-01"),
    status: "ACTIVE",
  };
  const service = new UnitBudgetService(
    {
      clientBudget: {
        findMany: (query: { select?: unknown }) =>
          Promise.resolve(
            query.select === undefined
              ? [row]
              : [
                  {
                    ...row,
                    alertThresholds: thresholds,
                    alertOnExceeded: false,
                    alertRevision: 2,
                    wallet: { countryCode: "ML", environment: "SANDBOX" },
                  },
                ],
          ),
      },
      clientTransactionCategory: {
        findMany: () => Promise.resolve([{ transactionId: "tx", category: "Transport" }]),
      },
      clientTransactionCategorySplit: { findMany: () => Promise.resolve([]) },
      ledgerEntry: {
        findMany: () =>
          Promise.resolve([
            {
              transactionId: "tx",
              amount: 90n,
              currencyCode: "XOF",
              account: { wallet: { id: "wallet" } },
              transaction: { effectiveAt: new Date("2027-01-15") },
            },
          ]),
      },
    } as never,
    { evaluateForClient: () => Promise.resolve({ allowed: true }) } as never,
    {
      createWithClient: (_database: unknown, notification: (typeof notifications)[number]) => {
        notifications.push(notification);
        return Promise.resolve({});
      },
    } as never,
  );
  await service.notifyCategoryUsage("owner", "Transport");
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0]?.idempotencyKey, "budget-alert:budget:r2:75");
  assert.deepEqual(notifications[0].metadata, {
    budgetId: "budget",
    threshold: "75",
    revision: 2,
  });
  thresholds = [];
  await service.notifyCategoryUsage("owner", "Transport");
  assert.equal(notifications.length, 1);
});
