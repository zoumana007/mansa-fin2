import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "./support/budget-service.js";

const january = { gte: new Date("2027-01-01"), lte: new Date("2027-02-01") };
const march = { gte: new Date("2027-03-01"), lte: new Date("2027-04-01") };
function fixture(multiWallet = false, trackable = true) {
  const queries: Record<string, unknown> = {};
  const budgets = [january, march].map((window, i) => ({
    id: `budget-${String(i)}`,
    walletId: "wallet-a",
    scope: trackable ? "CATEGORY" : "CARD",
    scopeValue: "Transport",
    currencyCode: "XOF",
    limitAmount: 100n,
    periodStart: window.gte,
    periodEnd: window.lte,
  }));
  const annotation = (name: string, result: unknown[]) => ({
    findMany: (query: unknown) => {
      queries[name] = query;
      return Promise.resolve(result);
    },
  });
  const service = new BudgetService(
    {
      clientBudget: { findMany: () => Promise.resolve(budgets) },
      clientTransactionCategory: annotation("category", []),
      clientTransactionCategorySplit: annotation(
        "split",
        multiWallet
          ? [
              {
                transactionId: "tx",
                category: "Transport",
                amount: 10n,
                currencyCode: "XOF",
              },
            ]
          : [],
      ),
      ledgerEntry: annotation(
        "ledger",
        multiWallet
          ? ["wallet-a", "wallet-b"].map((id) => ({
              transactionId: "tx",
              amount: 10n,
              fractionalAtoms: 0,
              currencyCode: "XOF",
              account: { wallet: { id } },
              transaction: { effectiveAt: new Date("2027-01-15") },
            }))
          : [],
      ),
    } as never,
    { evaluateForClient: () => Promise.resolve({ allowed: true }) } as never,
  );
  return { service, queries };
}

void test("budget queries use disjoint inclusive periods and retain owner isolation on every source", async () => {
  const { service, queries } = fixture();
  assert.equal((await service.usage("owner")).length, 2);
  const transaction = {
    status: "POSTED",
    OR: [january, march].map((window) => ({
      effectiveAt: { gte: window.gte, lt: new Date(window.lte.getTime() + 1) },
    })),
  };
  const debit = {
    status: "POSTED",
    direction: "DEBIT",
    account: { wallet: { ownerUserId: "owner" } },
  };
  for (const name of ["category", "split"]) {
    assert.deepEqual((queries[name] as { where: unknown }).where, {
      ownerUserId: "owner",
      transaction: { ...transaction, entries: { some: debit } },
    });
  }
  assert.deepEqual((queries.ledger as { where: unknown }).where, { ...debit, transaction });
});

void test("windowing must not hide another wallet and accept an ambiguous allocation", async () => {
  await assert.rejects(fixture(true).service.usage("owner"), /Multi-wallet allocation/);
});

void test("unsupported scopes do not scan Ledger or annotations", async () => {
  const { service, queries } = fixture(false, false);
  assert.deepEqual(await service.usage("owner"), []);
  assert.deepEqual(queries, {});
});

void test("project link reads bind each budget to its own period, wallet and currency", async () => {
  const projectId = "11111111-1111-4111-8111-111111111111";
  const budgets = [january, march].map((window, index) => ({
    id: `budget-${String(index)}`,
    walletId: `wallet-${String(index)}`,
    scope: "PROJECT",
    scopeValue: projectId,
    currencyCode: "XOF",
    limitAmount: 100n,
    periodStart: window.gte,
    periodEnd: window.lte,
  }));
  let linksRead = 0;
  const empty = { findMany: () => Promise.resolve([]) };
  const service = new BudgetService(
    {
      clientBudget: { findMany: () => Promise.resolve(budgets) },
      clientProject: { findMany: () => Promise.resolve([{ id: projectId, currencyCode: "XOF" }]) },
      clientBudgetTransactionLink: {
        findMany: (query: unknown) => {
          linksRead++;
          assert.deepEqual(query, {
            where: {
              budget: { ownerUserId: "owner" },
              OR: budgets.map((budget) => ({
                budgetId: budget.id,
                transaction: {
                  status: "POSTED",
                  currencyCode: budget.currencyCode,
                  effectiveAt: {
                    gte: budget.periodStart,
                    lt: new Date(budget.periodEnd.getTime() + 1),
                  },
                  entries: {
                    some: {
                      status: "POSTED",
                      direction: "DEBIT",
                      currencyCode: budget.currencyCode,
                      account: { wallet: { id: budget.walletId, ownerUserId: "owner" } },
                    },
                  },
                },
              })),
            },
            select: { budgetId: true, transactionId: true },
          });
          return Promise.resolve([]);
        },
      },
      clientTransactionCategory: empty,
      clientTransactionCategorySplit: empty,
      ledgerEntry: empty,
    } as never,
    { evaluateForClient: () => Promise.resolve({ allowed: true }) } as never,
  );
  const results = await service.usage("owner");
  assert.equal(linksRead, 1);
  assert.equal(results.length, 2);
  assert.ok(results.every((result) => result.spentAmount === "0"));
});
