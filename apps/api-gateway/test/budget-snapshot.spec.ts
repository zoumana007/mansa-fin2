import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "../src/budget/budget.service.js";

const allowed = { evaluateForClient: () => Promise.resolve({ allowed: true }) };
void test("budget reads use one read-only repeatable snapshot and never the root client", async () => {
  const trace: string[] = [];
  const snapshot = {
    $executeRaw: (sql: TemplateStringsArray) => {
      assert.equal(sql.join(""), "SET TRANSACTION READ ONLY");
      trace.push("read-only");
      return Promise.resolve(0);
    },
    clientBudget: {
      findMany: () => {
        trace.push("budgets");
        return Promise.resolve([
          {
            id: "budget",
            scope: "PERIOD",
            scopeValue: null,
            walletId: "wallet",
            limitAmount: 100n,
            currencyCode: "XOF",
            periodStart: new Date("2027-01-01"),
            periodEnd: new Date("2027-02-01"),
          },
        ]);
      },
    },
    clientTransactionCategory: {
      findMany: () => {
        trace.push("categories");
        return Promise.resolve([]);
      },
    },
    clientTransactionCategorySplit: {
      findMany: () => {
        trace.push("splits");
        return Promise.resolve([]);
      },
    },
    ledgerEntry: {
      findMany: () => {
        trace.push("ledger");
        return Promise.resolve([
          {
            transactionId: "tx",
            amount: 40n,
            fractionalAtoms: 0,
            currencyCode: "XOF",
            account: { wallet: { id: "wallet" } },
            transaction: { effectiveAt: new Date("2027-01-15"), payment: null },
          },
        ]);
      },
    },
  };
  let transactions = 0;
  const root = new Proxy(
    {
      $transaction: (read: (db: typeof snapshot) => Promise<unknown>, options: unknown) => {
        transactions++;
        assert.deepEqual(options, {
          isolationLevel: "RepeatableRead",
          maxWait: 5_000,
          timeout: 15_000,
        });
        return read(snapshot);
      },
    },
    {
      get(target, name) {
        assert.equal(name, "$transaction", "No root read outside the snapshot");
        return Reflect.get(target, name);
      },
    },
  );
  const result = await new BudgetService(root as never, allowed as never).usage("owner");
  assert.equal(transactions, 1);
  assert.deepEqual(trace, ["read-only", "budgets", "categories", "ledger", "splits"]);
  assert.ok(result[0]);
  assert.equal(result[0].spentAmount, "40");
  assert.equal(result[0].remainingAmount, "60");
});

void test("capability denial never opens a budget snapshot", async () => {
  const service = new BudgetService(
    {} as never,
    { evaluateForClient: () => Promise.resolve({ allowed: false }) } as never,
  );
  await assert.rejects(service.usage("owner"));
});

void test("snapshot setup, database and timeout failures never fall back to mixed or partial results", async () => {
  for (const stage of ["read-only", "budgets", "timeout"]) {
    let transactions = 0;
    const service = new BudgetService(
      {
        $transaction: async (read: (db: unknown) => Promise<unknown>) => {
          transactions++;
          if (stage === "timeout") throw Error("snapshot timeout");
          return read({
            $executeRaw: () => {
              if (stage === "read-only") throw Error("read-only refused");
              return Promise.resolve(0);
            },
            clientBudget: {
              findMany: () => {
                throw Error("budgets unavailable");
              },
            },
          });
        },
      } as never,
      allowed as never,
    );
    await assert.rejects(service.usage("owner"), /refused|unavailable|timeout/);
    assert.equal(transactions, 1);
  }
});

void test("even an empty budget set completes through the read-only transaction", async () => {
  let completed = false;
  const service = new BudgetService(
    {
      $transaction: async (read: (db: unknown) => Promise<unknown>) => {
        const result = await read({
          $executeRaw: () => Promise.resolve(0),
          clientBudget: { findMany: () => Promise.resolve([]) },
        });
        completed = true;
        return result;
      },
    } as never,
    allowed as never,
  );
  assert.deepEqual(await service.usage("owner"), []);
  assert.equal(completed, true);
});
