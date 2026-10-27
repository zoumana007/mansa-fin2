import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "../src/budget/budget.service.js";

const source = "22222222-2222-4222-8222-222222222222";
const tx = "44444444-4444-4444-8444-444444444444";
const enabled = {
  allowed: true,
  mode: "ENABLED",
  servicingEnabled: true,
  newOperationsEnabled: true,
};
function fixture(scope = "CATEGORY") {
  const row = {
    id: "budget",
    ownerUserId: "owner",
    title: "Transport",
    scope,
    scopeValue: scope === "PERIOD" ? null : scope === "CATEGORY" ? "Transport" : source,
    walletId: "wallet",
    currencyCode: "XOF",
    limitAmount: 200n,
    periodStart: new Date("2027-01-01"),
    periodEnd: new Date("2027-02-01"),
    status: "ARCHIVED",
    settingsRevision: 2,
  };
  let visible = true;
  let count = 1;
  const decision = { ...enabled };
  const queries: unknown[] = [];
  const database = {
    $executeRaw: () => Promise.resolve(0),
    clientBudget: {
      findFirst: () => Promise.resolve(visible ? row : null),
      findMany: () => Promise.resolve([row]),
    },
    wallet: { findFirst: () => Promise.resolve({ id: "wallet", environment: "test" }) },
    clientProject: {
      findFirst: () => Promise.resolve(visible ? { id: source } : null),
      findMany: () => Promise.resolve([{ id: source, currencyCode: "XOF" }]),
    },
    expenseGroup: {
      findFirst: () => Promise.resolve(visible ? { id: source } : null),
      findMany: () => Promise.resolve([{ id: source, environment: "test" }]),
    },
    merchantProfile: { findFirst: () => Promise.resolve({ id: source }) },
    clientBudgetTransactionLink: {
      findMany: () => Promise.resolve([{ budgetId: "budget", transactionId: tx }]),
    },
    ledgerTransaction: {
      findFirst: () => Promise.resolve(null),
      findMany: (query: unknown) => {
        queries.push(query);
        return Promise.resolve(
          Array.from({ length: count }, (_, i) => ({
            id: i === 0 ? tx : `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`,
            description: "Trajet",
            effectiveAt: new Date("2027-01-15"),
          })),
        );
      },
    },
    clientTransactionCategory: {
      findMany: () => Promise.resolve([{ transactionId: tx, category: "Transport" }]),
    },
    clientTransactionCategorySplit: {
      findMany: () =>
        Promise.resolve([
          { transactionId: tx, category: "Transport", currencyCode: "XOF", amount: 60n },
          { transactionId: tx, category: "Loisirs", currencyCode: "XOF", amount: 40n },
        ]),
    },
    ledgerEntry: {
      findMany: () =>
        Promise.resolve([
          {
            transactionId: tx,
            amount: 100n,
            currencyCode: "XOF",
            account: { wallet: { id: "wallet" } },
            transaction: {
              effectiveAt: new Date("2027-01-15"),
              environment: "test",
              expenseShares: [{ expenseGroupId: source, environment: "test" }],
              payment: {
                status: "COMPLETED",
                payerWalletId: "wallet",
                currencyCode: "XOF",
                payeeWallet: { merchantProfile: { id: source } },
              },
            },
          },
        ]),
    },
  };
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
    row,
    queries,
    decision,
    hide: () => {
      visible = false;
    },
    many: () => {
      count = 51;
    },
  };
}

void test("all five expense scopes reuse counted Ledger contributions, including archived budgets", async () => {
  for (const scope of ["CATEGORY", "PERIOD", "GROUP", "PROJECT", "MERCHANT"]) {
    const f = fixture(scope);
    const page = await f.service.expenseTransactions("owner", "budget");
    assert.equal(page.items.length, 1, scope);
    assert.equal(page.items[0]?.amount, scope === "CATEGORY" ? "60" : "100", scope);
    assert.equal(page.revision, 2);
    assert.equal(page.nextCursor, null);
    assert.equal((f.queries[0] as { take: number }).take, 51);
  }
});

void test("expense reads reject foreign budgets, changed revisions, invalid cursors and unsupported sources", async () => {
  const f = fixture();
  await assert.rejects(f.service.expenseTransactions("owner", "budget", tx));
  await assert.rejects(f.service.expenseTransactions("owner", "budget", undefined, "1"));
  await assert.rejects(f.service.expenseTransactions("owner", "budget", tx, "2"));
  assert.equal(f.queries.length, 0);
  f.row.scope = "CARD";
  await assert.rejects(f.service.expenseTransactions("owner", "budget"));
  f.hide();
  await assert.rejects(f.service.expenseTransactions("owner", "budget"));
});

void test("scanned pages remain bounded and retain continuation even when only one row contributes", async () => {
  const f = fixture();
  f.many();
  const page = await f.service.expenseTransactions("owner", "budget");
  assert.equal(page.scannedCount, 50);
  assert.equal(page.items.length, 1);
  assert.ok(page.nextCursor);
});

void test("scope updates validate sources before clearing links and retain precise Control rights", async () => {
  for (const scope of ["CATEGORY", "PERIOD", "MERCHANT", "GROUP", "PROJECT"] as const) {
    let row = {
      id: "budget",
      title: "Projet",
      walletId: "wallet",
      currencyCode: "XOF",
      status: "ACTIVE",
      scope: "PROJECT" as string,
      scopeValue: source as string | null,
      limitAmount: 100n,
      periodStart: new Date("2027-01-01"),
      periodEnd: new Date("2027-02-01"),
      settingsRevision: 0,
      alertRevision: 0,
    };
    let deleted = 0;
    const audits: unknown[] = [];
    const validated: string[] = [];
    const decision = { ...enabled };
    const db = {
      $queryRaw: (sql: TemplateStringsArray) =>
        Promise.resolve(
          sql.join("").includes("pg_trigger") ? [{ ready: true }] : [{ id: "budget" }],
        ),
      wallet: { findFirst: () => Promise.resolve({ id: "wallet", environment: "test" }) },
      clientProject: {
        findFirst: () => {
          validated.push("PROJECT");
          return Promise.resolve({ id: source });
        },
      },
      expenseGroup: {
        findFirst: () => {
          validated.push("GROUP");
          return Promise.resolve({ id: source });
        },
      },
      merchantProfile: {
        findFirst: () => {
          validated.push("MERCHANT");
          return Promise.resolve({ id: source });
        },
      },
      clientBudgetTransactionLink: {
        deleteMany: () => {
          deleted++;
          return Promise.resolve({ count: 2 });
        },
      },
      clientBudget: {
        findFirst: () => Promise.resolve(row),
        update: ({ data }: { data: Record<string, unknown> }) => {
          row = {
            ...row,
            ...data,
            settingsRevision: row.settingsRevision + 1,
            alertRevision: row.alertRevision + 1,
          };
          return Promise.resolve(row);
        },
      },
      accessAudit: {
        create: (audit: unknown) => {
          audits.push(audit);
          return Promise.resolve({});
        },
      },
    };
    const service = new BudgetService(
      { $transaction: (write: (database: unknown) => Promise<unknown>) => write(db) } as never,
      { evaluateForClient: () => Promise.resolve(decision) } as never,
    );
    const scopeValue =
      scope === "PERIOD"
        ? null
        : scope === "CATEGORY"
          ? "Transport"
          : "33333333-3333-4333-8333-333333333333";
    const input = { expectedRevision: 0, title: row.title, limitAmount: "100", scope, scopeValue };
    const next = await service.updateSettings("owner", "budget", input);
    assert.equal(next.scope, scope);
    assert.equal(next.scopeValue, scopeValue);
    assert.equal(deleted, 1);
    assert.equal(audits.length, 1);
    assert.equal(JSON.stringify(audits).includes('"scopeValue":'), false);
    if (["PROJECT", "GROUP", "MERCHANT"].includes(scope)) assert.deepEqual(validated, [scope]);
    await service.updateSettings("owner", "budget", input);
    assert.equal(audits.length, 1, "retry of the same intent must not clear links or audit twice");
    decision.mode = "READ_ONLY";
    assert.deepEqual(await service.access("owner"), { canCreate: false, canService: false });
    await assert.rejects(
      service.updateSettings("owner", "budget", { ...input, title: "Refusé", expectedRevision: 1 }),
    );
    assert.equal(deleted, 1);
  }
});
