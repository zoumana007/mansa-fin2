import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "../src/budget/budget.service.js";
import { BudgetService as UnitBudgetService } from "./support/budget-service.js";
const user = "11111111-1111-4111-8111-111111111111";
const projectId = "22222222-2222-4222-8222-222222222222";
const budgetId = "33333333-3333-4333-8333-333333333333";
const transactionId = "44444444-4444-4444-8444-444444444444";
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
  title: "Projet",
  scope: "PROJECT" as const,
  scopeValue: projectId,
  walletId: "wallet",
  currencyCode: "XOF",
  limitAmount: "100",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
};
const budget = {
  ...input,
  id: budgetId,
  periodStart: new Date(input.periodStart),
  periodEnd: new Date(input.periodEnd),
  limitAmount: 100n,
  status: "ACTIVE",
};

void test("project budget creation verifies the owned project and source currency, never its declared balance", async () => {
  let found = false;
  const service = new UnitBudgetService(
    {
      wallet: { findFirst: () => Promise.resolve({ id: "wallet", currencyCode: "XOF" }) },
      clientProject: {
        findFirst: (query: unknown) => {
          assert.deepEqual(query, {
            where: { id: projectId, ownerUserId: user, currencyCode: "XOF" },
            select: { id: true },
          });
          return Promise.resolve(found ? { id: projectId } : null);
        },
      },
      clientBudget: { create: () => Promise.resolve(budget) },
    } as never,
    allowed as never,
  );
  await assert.rejects(service.create(user, { ...input, scopeValue: "Nom du projet" }), /inputs/);
  await assert.rejects(service.create(user, input), /project is not available/);
  found = true;
  assert.equal((await service.create(user, input)).id, budgetId);
});

void test("project source discovery is owner/currency scoped, bounded and projects no declared money", async () => {
  const service = new BudgetService(
    {
      wallet: { findFirst: () => Promise.resolve({ id: "wallet", currencyCode: "XOF" }) },
      clientProject: {
        findMany: (query: unknown) => {
          assert.deepEqual(query, {
            where: { ownerUserId: user, currencyCode: "XOF" },
            select: { id: true, title: true },
            orderBy: { id: "asc" },
            take: 101,
          });
          return Promise.resolve([{ id: projectId, title: "Projet", currentAmount: 999999n }]);
        },
      },
    } as never,
    allowed as never,
  );
  assert.deepEqual(await service.projects(user, "wallet"), {
    walletId: "wallet",
    items: [{ id: projectId, name: "Projet" }],
    nextCursor: null,
  });
});

void test("project consumption uses only its persisted links and exact owned Ledger debit", async () => {
  const service = new UnitBudgetService(
    {
      clientBudget: { findMany: () => Promise.resolve([budget]) },
      clientProject: {
        findMany: () =>
          Promise.resolve([{ id: projectId, currencyCode: "XOF", currentAmount: 999999n }]),
      },
      clientBudgetTransactionLink: {
        findMany: (query: unknown) => {
          assert.deepEqual(query, {
            where: {
              budget: { ownerUserId: user },
              OR: [
                {
                  budgetId,
                  transaction: {
                    status: "POSTED",
                    currencyCode: "XOF",
                    effectiveAt: {
                      gte: budget.periodStart,
                      lt: new Date(budget.periodEnd.getTime() + 1),
                    },
                    entries: {
                      some: {
                        status: "POSTED",
                        direction: "DEBIT",
                        currencyCode: "XOF",
                        account: { wallet: { id: "wallet", ownerUserId: user } },
                      },
                    },
                  },
                },
              ],
            },
            select: { budgetId: true, transactionId: true },
          });
          return Promise.resolve([{ budgetId, transactionId }]);
        },
      },
      clientTransactionCategory: { findMany: () => Promise.resolve([]) },
      clientTransactionCategorySplit: { findMany: () => Promise.resolve([]) },
      ledgerEntry: {
        findMany: () =>
          Promise.resolve(
            [transactionId, "unlinked"].map((id) => ({
              transactionId: id,
              amount: 0n,
              fractionalAtoms: 5000,
              currencyCode: "XOF",
              account: { wallet: { id: "wallet" } },
              transaction: { effectiveAt: new Date("2027-01-15") },
            })),
          ),
      },
    } as never,
    allowed as never,
  );
  const result = (await service.usage(user))[0];
  assert.ok(result);
  assert.deepEqual(result.exactSpentAmount, {
    version: 1,
    unit: "MINOR_UNIT",
    numerator: "1",
    denominator: "2",
  });
});

function mutationFixture() {
  let inWrite = false;
  const decisions = {
    budgets: { allowed: true, mode: "ENABLED", servicingEnabled: true, newOperationsEnabled: true },
    projects: {
      allowed: true,
      mode: "ENABLED",
      servicingEnabled: true,
      newOperationsEnabled: true,
    },
  };
  let linked = false;
  let status = "ACTIVE";
  let eligible = true;
  const events: unknown[] = [];
  const database = {
    $queryRaw: (sql: TemplateStringsArray) => {
      const text = sql.join("");
      return Promise.resolve(text.includes("pg_trigger") ? [{ ready: true }] : [{ id: budgetId }]);
    },
    clientBudget: { findFirst: () => Promise.resolve({ ...budget, status }) },
    wallet: { findFirst: () => Promise.resolve({ id: "wallet" }) },
    clientProject: { findFirst: () => Promise.resolve({ id: projectId }) },
    ledgerTransaction: {
      findFirst: (query: unknown) => {
        const text = JSON.stringify(query);
        assert.ok(text.includes(`"ownerUserId":"${user}"`));
        assert.ok(text.includes('"direction":"DEBIT"'));
        return Promise.resolve(eligible ? { id: transactionId } : null);
      },
    },
    clientBudgetTransactionLink: {
      findUnique: () => Promise.resolve(linked ? { id: "link" } : null),
      create: () => {
        linked = true;
        return Promise.resolve({});
      },
      deleteMany: () => {
        linked = false;
        return Promise.resolve({ count: 1 });
      },
    },
    accessAudit: {
      create: (event: unknown) => {
        events.push(event);
        return Promise.resolve({});
      },
    },
  };
  const service = new BudgetService(
    {
      $transaction: async (write: (db: unknown) => Promise<unknown>) => {
        inWrite = true;
        try {
          return await write(database);
        } finally {
          inWrite = false;
        }
      },
    } as never,
    {
      evaluateForClient: (_userId: string, key: keyof typeof decisions) => {
        assert.equal(
          inWrite,
          false,
          "Capability reads must not acquire root connections while holding the Budget lock",
        );
        return Promise.resolve(decisions[key]);
      },
    } as never,
  );
  return {
    service,
    events,
    decisions,
    linked: () => linked,
    archive: () => {
      status = "ARCHIVED";
    },
    rejectSource: () => {
      eligible = false;
    },
  };
}
void test("project attach/detach are desired-state idempotent, audited and do not write Ledger", async () => {
  const f = mutationFixture();
  await f.service.setProjectTransaction(user, budgetId, transactionId, true);
  await f.service.setProjectTransaction(user, budgetId, transactionId, true);
  assert.equal(f.linked(), true);
  assert.equal(f.events.length, 1);
  await f.service.setProjectTransaction(user, budgetId, transactionId, false);
  await f.service.setProjectTransaction(user, budgetId, transactionId, false);
  assert.equal(f.linked(), false);
  assert.equal(f.events.length, 2);
  assert.ok(JSON.stringify(f.events).includes("budget.transaction.unlinked"));
});
void test("foreign/unposted source and archived budget cannot create a project link", async () => {
  const f = mutationFixture();
  f.rejectSource();
  await assert.rejects(
    f.service.setProjectTransaction(user, budgetId, transactionId, true),
    /transaction is not available/,
  );
  f.archive();
  await assert.rejects(
    f.service.setProjectTransaction(user, budgetId, transactionId, true),
    /Archived/,
  );
  assert.equal(f.events.length, 0);
});
void test("both Budget and Project modes prohibit new links but preserve idempotence and permitted servicing", async () => {
  for (const key of ["budgets", "projects"] as const) {
    for (const mode of ["READ_ONLY", "SERVICING_ONLY", "MAINTENANCE", "DISABLED"]) {
      const f = mutationFixture();
      f.decisions[key].mode = mode;
      await assert.rejects(
        f.service.setProjectTransaction(user, budgetId, transactionId, true),
        /capability/,
      );
      assert.equal(f.linked(), false);
      assert.equal(f.events.length, 0);
    }
    const f = mutationFixture();
    f.decisions[key].newOperationsEnabled = false;
    await assert.rejects(
      f.service.setProjectTransaction(user, budgetId, transactionId, true),
      /capability/,
    );
    assert.equal(f.events.length, 0);
    f.decisions[key].newOperationsEnabled = true;
    await f.service.setProjectTransaction(user, budgetId, transactionId, true);
    f.decisions[key].mode = "READ_ONLY";
    // Confirming an existing desired state is a read, not a new write.
    await f.service.setProjectTransaction(user, budgetId, transactionId, true);
    await assert.rejects(
      f.service.setProjectTransaction(user, budgetId, transactionId, false),
      /capability/,
    );
    assert.equal(f.linked(), true);
    assert.equal(f.events.length, 1);
    f.decisions[key].mode = "SERVICING_ONLY";
    f.decisions[key].servicingEnabled = false;
    await assert.rejects(
      f.service.setProjectTransaction(user, budgetId, transactionId, false),
      /capability/,
    );
    assert.equal(f.linked(), true);
    f.decisions[key].servicingEnabled = true;
    await f.service.setProjectTransaction(user, budgetId, transactionId, false);
    assert.equal(f.linked(), false);
    assert.equal(f.events.length, 2);
    await f.service.setProjectTransaction(user, budgetId, transactionId, false);
    assert.equal(f.events.length, 2);
  }
});
void test("project capability denial blocks discovery and classification before database access", async () => {
  const denied = new BudgetService(
    {} as never,
    {
      evaluateForClient: (_id: string, key: string) =>
        Promise.resolve({ allowed: key !== "projects" }),
    } as never,
  );
  await assert.rejects(denied.projects(user, "wallet"), /capability/);
  await assert.rejects(denied.projectTransactions(user, budgetId), /capability/);
  await assert.rejects(
    denied.setProjectTransaction(user, budgetId, transactionId, true),
    /capability/,
  );
});
void test("legacy names and inaccessible projects never get invented consumption", async () => {
  for (const value of ["Projet nommé", projectId]) {
    const service = new UnitBudgetService(
      {
        clientBudget: { findMany: () => Promise.resolve([{ ...budget, scopeValue: value }]) },
        clientProject: { findMany: () => Promise.resolve([]) },
      } as never,
      allowed as never,
    );
    assert.deepEqual(await service.usage(user), []);
  }
});

void test("candidate pagination is bounded, exact, source-scoped and rejects a foreign cursor", async () => {
  let reads = 0;
  const rows = Array.from({ length: 51 }, (_, i) => ({
    id: `44444444-4444-4444-8444-${String(200 - i).padStart(12, "0")}`,
    description: "Dépense",
    effectiveAt: new Date("2027-01-15"),
    entries: [{ amount: 0n, fractionalAtoms: 5000 }],
    budgetTransactionLinks: [],
  }));
  const service = new BudgetService(
    {
      $transaction: (read: (db: unknown) => Promise<unknown>) =>
        read({
          $executeRaw: () => Promise.resolve(0),
          clientBudget: { findFirst: () => Promise.resolve(budget) },
          wallet: { findFirst: () => Promise.resolve({ id: "wallet" }) },
          clientProject: { findFirst: () => Promise.resolve({ id: projectId }) },
          ledgerTransaction: {
            findFirst: () => Promise.resolve(null),
            findMany: (query: { take: number; where: unknown; orderBy: unknown }) => {
              reads++;
              assert.equal(query.take, 51);
              assert.deepEqual(query.orderBy, [{ effectiveAt: "desc" }, { id: "desc" }]);
              assert.ok(JSON.stringify(query.where).includes(`"ownerUserId":"${user}"`));
              assert.ok(JSON.stringify(query.where).includes('"currencyCode":"XOF"'));
              return Promise.resolve(rows);
            },
          },
        }),
    } as never,
    allowed as never,
  );
  const page = await service.projectTransactions(user, budgetId);
  assert.equal(page.items.length, 50);
  assert.equal(page.nextCursor, rows[49]?.id);
  assert.deepEqual(page.items[0]?.exactAmount, {
    version: 1,
    unit: "MINOR_UNIT",
    numerator: "1",
    denominator: "2",
  });
  await assert.rejects(
    service.projectTransactions(user, budgetId, transactionId),
    /cursor is not available/,
  );
  assert.equal(reads, 1);
});

void test("a validated project cursor delegates exact ordered continuation to Prisma, never a rounded JS timestamp", async () => {
  let reads = 0;
  const database = {
    $executeRaw: () => Promise.resolve(0),
    clientBudget: { findFirst: () => Promise.resolve(budget) },
    wallet: { findFirst: () => Promise.resolve({ id: "wallet" }) },
    clientProject: { findFirst: () => Promise.resolve({ id: projectId }) },
    ledgerTransaction: {
      findFirst: (query: { where: unknown; select: unknown }) => {
        assert.deepEqual(query.select, { id: true });
        const source = JSON.stringify(query.where);
        assert.ok(source.includes(`"ownerUserId":"${user}"`));
        assert.ok(source.includes(`"id":"${transactionId}"`));
        assert.ok(source.includes('"direction":"DEBIT"'));
        return Promise.resolve({ id: transactionId });
      },
      findMany: (query: {
        cursor: unknown;
        skip: number;
        where: unknown;
        orderBy: unknown;
        take: number;
      }) => {
        reads++;
        assert.deepEqual(query.cursor, { id: transactionId });
        assert.equal(query.skip, 1);
        assert.equal(query.take, 51);
        assert.deepEqual(query.orderBy, [{ effectiveAt: "desc" }, { id: "desc" }]);
        assert.deepEqual(query.where, {
          status: "POSTED",
          currencyCode: "XOF",
          effectiveAt: { gte: budget.periodStart, lt: new Date(budget.periodEnd.getTime() + 1) },
          entries: {
            some: {
              status: "POSTED",
              direction: "DEBIT",
              currencyCode: "XOF",
              account: { wallet: { id: "wallet", ownerUserId: user } },
            },
          },
        });
        return Promise.resolve([]);
      },
    },
  };
  const service = new BudgetService(
    { $transaction: (read: (db: unknown) => Promise<unknown>) => read(database) } as never,
    allowed as never,
  );
  assert.equal((await service.projectTransactions(user, budgetId, transactionId)).nextCursor, null);
  assert.equal(reads, 1);
});
