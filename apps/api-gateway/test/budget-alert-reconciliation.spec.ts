import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "../src/budget/budget.service.js";

function fixture(skipDelivery = false) {
  const trace: string[] = [];
  const notifications: { actor: string | null; input: { idempotencyKey: string } }[] = [];
  const row = {
    id: "budget",
    walletId: "wallet",
    scope: "PERIOD",
    scopeValue: null,
    status: "ACTIVE",
    title: "Budget",
    currencyCode: "XOF",
    limitAmount: 1n,
    periodStart: new Date("2027-01-01"),
    periodEnd: new Date("2027-02-01"),
    alertThresholds: [50],
    alertOnExceeded: false,
    alertRevision: 3,
    wallet: { countryCode: "ML", environment: "SANDBOX" },
  };
  const snapshot = {
    $executeRaw: () => {
      trace.push("read-only");
      return Promise.resolve(0);
    },
    clientBudget: {
      findMany: (query: { where: unknown; select?: unknown }) => {
        assert.deepEqual(
          query.where,
          query.select === undefined
            ? { ownerUserId: "owner", status: { not: "ARCHIVED" }, id: { in: ["budget"] } }
            : { ownerUserId: "owner", status: "ACTIVE", id: "budget" },
        );
        trace.push(query.select === undefined ? "usage" : "preferences");
        return Promise.resolve([row]);
      },
    },
    clientTransactionCategory: { findMany: () => Promise.resolve([]) },
    clientTransactionCategorySplit: { findMany: () => Promise.resolve([]) },
    ledgerEntry: {
      findMany: () =>
        Promise.resolve([
          {
            transactionId: "tx",
            amount: 0n,
            fractionalAtoms: 5000,
            currencyCode: "XOF",
            account: { wallet: { id: "wallet" } },
            transaction: { effectiveAt: new Date("2027-01-15") },
          },
        ]),
    },
  };
  const writer = {
    $queryRaw: (sql: TemplateStringsArray, ...values: unknown[]) => {
      assert.match(sql.join(""), /status = 'ACTIVE'/);
      assert.match(sql.join(""), /FOR UPDATE/);
      assert.deepEqual(values, ["budget", "owner", 3]);
      trace.push("preflight");
      return Promise.resolve(skipDelivery ? [] : [{ id: "budget" }]);
    },
  };
  const root = new Proxy(
    {
      $transaction: async (
        callback: (db: unknown) => Promise<unknown>,
        options: { isolationLevel?: string },
      ) => {
        if (options.isolationLevel === "RepeatableRead") return callback(snapshot);
        trace.push("write");
        return callback(writer);
      },
    },
    {
      get: (target, name) => {
        assert.equal(name, "$transaction", "No mixed root data reads");
        return Reflect.get(target, name);
      },
    },
  );
  const service = new BudgetService(
    root as never,
    { evaluateForClient: () => Promise.resolve({ allowed: true }) } as never,
    {
      createWithClient: (db: unknown, input: { idempotencyKey: string }, actor: string | null) => {
        assert.equal(db, writer);
        notifications.push({ input, actor });
        return Promise.resolve({});
      },
    } as never,
  );
  return { service, notifications, trace };
}

void test("periodic Budget alerts use one exact private snapshot, target one owned budget and audit a system actor", async () => {
  const f = fixture();
  await f.service.notifyBudgetUsage("owner", "budget");
  assert.deepEqual(f.trace, ["read-only", "usage", "preferences", "write", "preflight"]);
  assert.equal(f.notifications.length, 1);
  assert.equal(f.notifications[0]?.actor, null);
  assert.equal(f.notifications[0].input.idempotencyKey, "budget-alert:budget:r3:50");
});
void test("changed alert revision or lifecycle suppresses stale notification creation", async () => {
  const f = fixture(true);
  await f.service.notifyBudgetUsage("owner", "budget");
  assert.equal(f.notifications.length, 0);
});
void test("disabled Budget capability and missing notification service cannot start reconciliation reads", async () => {
  const denied = new BudgetService(
    {} as never,
    { evaluateForClient: () => Promise.resolve({ allowed: false }) } as never,
    {} as never,
  );
  await denied.notifyBudgetUsage("owner", "budget");
  await assert.rejects(denied.notifyCategoryUsage("owner", "Transport"), /capability/);
  await new BudgetService({} as never, {} as never).notifyBudgetUsage("owner", "budget");
});
