import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "../src/budget/budget.service.js";

const allowed = {
  evaluateForClient: () =>
    Promise.resolve({
      allowed: true,
      mode: "ENABLED",
      servicingEnabled: true,
      newOperationsEnabled: true,
    }),
};
const input = {
  title: "Budget privé",
  scope: "PERIOD" as const,
  walletId: "wallet",
  currencyCode: "XOF",
  limitAmount: "9007199254740993",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
};

void test("budget creation and its minimized audit use the same transaction, never root writes", async () => {
  const trace: string[] = [];
  let audit: unknown;
  const service = new BudgetService(
    {
      wallet: {
        findFirst: () =>
          Promise.resolve({ id: "wallet", currencyCode: "XOF", environment: "SANDBOX" }),
      },
      $transaction: async (write: (db: unknown) => Promise<unknown>, options: unknown) => {
        assert.deepEqual(options, { maxWait: 5000, timeout: 15000 });
        const result = await write({
          $queryRaw: (sql: TemplateStringsArray) => {
            assert.ok(sql.join("").includes("client_budget_access_audit_immutable"));
            trace.push("guard");
            return Promise.resolve([{ ready: true }]);
          },
          clientBudget: {
            create: () => {
              trace.push("create");
              return Promise.resolve({ id: "budget", status: "ACTIVE" });
            },
          },
          accessAudit: {
            create: (value: unknown) => {
              trace.push("audit");
              audit = value;
              return Promise.resolve({});
            },
          },
        });
        trace.push("commit");
        return result;
      },
    } as never,
    allowed as never,
  );
  assert.equal((await service.create("owner", input)).id, "budget");
  assert.deepEqual(trace, ["guard", "create", "audit", "commit"]);
  assert.deepEqual(audit, {
    data: {
      actorUserId: "owner",
      action: "budget.created",
      targetType: "client_budget",
      targetId: "budget",
      newValue: {
        status: "ACTIVE",
        scope: "PERIOD",
        currencyCode: "XOF",
        limitAmount: input.limitAmount,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
      },
    },
  });
  assert.ok(!JSON.stringify(audit).includes(input.title));
});

void test("missing or disabled audit protection prevents all budget writes", async () => {
  for (const rows of [[], [{ ready: false }]]) {
    const service = new BudgetService(
      {
        wallet: { findFirst: () => Promise.resolve({ id: "wallet", currencyCode: "XOF" }) },
        clientBudget: { findFirst: () => Promise.resolve({ id: "budget", status: "ACTIVE" }) },
        $transaction: (write: (db: unknown) => Promise<unknown>) =>
          write({ $queryRaw: () => Promise.resolve(rows) }),
      } as never,
      allowed as never,
    );
    await assert.rejects(service.create("owner", input), /audit protection/);
    await assert.rejects(service.updateStatus("owner", "budget", "PAUSED"), /audit protection/);
  }
});

void test("audit failure rejects creation and cannot be presented as confirmed success", async () => {
  let completed = false;
  const service = new BudgetService(
    {
      wallet: { findFirst: () => Promise.resolve({ id: "wallet", currencyCode: "XOF" }) },
      $transaction: async (write: (db: unknown) => Promise<unknown>) => {
        const result = await write({
          $queryRaw: () => Promise.resolve([{ ready: true }]),
          clientBudget: { create: () => Promise.resolve({ id: "budget", status: "ACTIVE" }) },
          accessAudit: {
            create: () => {
              throw Error("audit unavailable");
            },
          },
        });
        completed = true;
        return result;
      },
    } as never,
    allowed as never,
  );
  await assert.rejects(service.create("owner", input), /audit unavailable/);
  assert.equal(completed, false);
});

void test("a successful status claim records the actual before/after states inside its transaction", async () => {
  const events: unknown[] = [];
  const service = new BudgetService(
    {
      clientBudget: { findFirst: () => Promise.resolve({ id: "budget", status: "ACTIVE" }) },
      $transaction: (write: (db: unknown) => Promise<unknown>) =>
        write({
          $queryRaw: () => Promise.resolve([{ ready: true }]),
          clientBudget: {
            updateMany: (query: unknown) => {
              assert.deepEqual(query, {
                where: { id: "budget", ownerUserId: "owner", status: "ACTIVE" },
                data: { status: "PAUSED" },
              });
              return Promise.resolve({ count: 1 });
            },
            findFirst: () => Promise.resolve({ id: "budget", status: "PAUSED" }),
          },
          accessAudit: {
            create: (event: unknown) => {
              events.push(event);
              return Promise.resolve({});
            },
          },
        }),
    } as never,
    allowed as never,
  );
  assert.equal((await service.updateStatus("owner", "budget", "PAUSED")).status, "PAUSED");
  assert.deepEqual(events, [
    {
      data: {
        actorUserId: "owner",
        action: "budget.status.changed",
        targetType: "client_budget",
        targetId: "budget",
        previousValue: { status: "ACTIVE" },
        newValue: { status: "PAUSED" },
      },
    },
  ]);
});

void test("an identical concurrent status already committed is verified without a duplicate audit", async () => {
  const service = new BudgetService(
    {
      clientBudget: { findFirst: () => Promise.resolve({ id: "budget", status: "ACTIVE" }) },
      $transaction: (write: (db: unknown) => Promise<unknown>) =>
        write({
          $queryRaw: () => Promise.resolve([{ ready: true }]),
          clientBudget: {
            updateMany: () => Promise.resolve({ count: 0 }),
            findFirst: () => Promise.resolve({ id: "budget", status: "PAUSED" }),
          },
        }),
    } as never,
    allowed as never,
  );
  assert.equal((await service.updateStatus("owner", "budget", "PAUSED")).status, "PAUSED");
});

void test("audit failure also rejects status changes; same-state reads do not create audit events", async () => {
  const same = new BudgetService(
    {
      clientBudget: { findFirst: () => Promise.resolve({ id: "budget", status: "ACTIVE" }) },
    } as never,
    allowed as never,
  );
  assert.equal((await same.updateStatus("owner", "budget", "ACTIVE")).status, "ACTIVE");
  const failing = new BudgetService(
    {
      clientBudget: { findFirst: () => Promise.resolve({ id: "budget", status: "ACTIVE" }) },
      $transaction: (write: (db: unknown) => Promise<unknown>) =>
        write({
          $queryRaw: () => Promise.resolve([{ ready: true }]),
          clientBudget: {
            updateMany: () => Promise.resolve({ count: 1 }),
            findFirst: () => Promise.resolve({ id: "budget", status: "PAUSED" }),
          },
          accessAudit: {
            create: () => {
              throw Error("audit unavailable");
            },
          },
        }),
    } as never,
    allowed as never,
  );
  await assert.rejects(failing.updateStatus("owner", "budget", "PAUSED"), /audit unavailable/);
});
