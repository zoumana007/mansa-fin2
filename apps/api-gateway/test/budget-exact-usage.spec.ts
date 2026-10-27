import assert from "node:assert/strict";
import test from "node:test";
import { BudgetService } from "./support/budget-service.js";
const exact = (numerator: string, denominator: string) => ({
  version: 1,
  unit: "MINOR_UNIT",
  numerator,
  denominator,
});
function fixture(
  entries: { amount: bigint; fractionalAtoms: number }[],
  scope: "PERIOD" | "CATEGORY" = "PERIOD",
  limitAmount = 1n,
  splits: { amount: bigint; category: string; currencyCode: string; transactionId: string }[] = [],
) {
  const notifications: unknown[] = [];
  const budget = {
    id: "budget",
    title: "École",
    scope,
    scopeValue: " ÉCOLE ",
    walletId: "wallet",
    currencyCode: "XOF",
    limitAmount,
    periodStart: new Date("2027-01-01"),
    periodEnd: new Date("2027-02-01"),
    wallet: { countryCode: "ML", environment: "SANDBOX" },
    alertThresholds: [50, 75, 90, 100],
    alertOnExceeded: true,
    alertRevision: 0,
  };
  const service = new BudgetService(
    {
      clientBudget: { findMany: () => Promise.resolve([budget]) },
      clientTransactionCategory: {
        findMany: () => Promise.resolve([{ transactionId: "tx", category: "e\u0301cole" }]),
      },
      clientTransactionCategorySplit: { findMany: () => Promise.resolve(splits) },
      ledgerEntry: {
        findMany: (query: unknown) => {
          assert.ok(JSON.stringify(query).includes('"fractionalAtoms":true'));
          return Promise.resolve(
            entries.map((entry) => ({
              ...entry,
              transactionId: "tx",
              currencyCode: "XOF",
              account: { wallet: { id: "wallet" } },
              transaction: { effectiveAt: new Date("2027-01-15") },
            })),
          );
        },
      },
    } as never,
    { evaluateForClient: () => Promise.resolve({ allowed: true }) } as never,
    {
      createWithClient: (_database: unknown, value: unknown) => {
        notifications.push(value);
        return Promise.resolve({});
      },
    } as never,
  );
  return { service, notifications };
}
void test("two half-unit posted debits aggregate before projection rather than disappearing", async () => {
  const f = fixture([
    { amount: 0n, fractionalAtoms: 5000 },
    { amount: 0n, fractionalAtoms: 5000 },
  ]);
  assert.deepEqual(await f.service.usage("owner"), [
    {
      budgetId: "budget",
      limitAmount: "1",
      spentAmount: "1",
      remainingAmount: "0",
      exceeded: false,
    },
  ]);
});
void test("category and period budgets retain exact partial units and amounts beyond Number precision", async () => {
  for (const scope of ["CATEGORY", "PERIOD"] as const) {
    const f = fixture(
      [{ amount: 9007199254740993n, fractionalAtoms: 1 }],
      scope,
      9007199254740994n,
    );
    const result = (await f.service.usage("owner"))[0];
    assert.ok(result);
    assert.equal(result.spentAmount, "9007199254740993");
    assert.equal(result.remainingAmount, "0");
    assert.deepEqual(result.exactSpentAmount, exact("90071992547409930001", "10000"));
    assert.deepEqual(result.exactRemainingAmount, exact("9999", "10000"));
    assert.equal(result.exceeded, false);
  }
});
void test("a fraction above the limit exceeds it and fractional thresholds emit the correct private alert", async () => {
  const exceeded = fixture([{ amount: 1n, fractionalAtoms: 1 }], "CATEGORY");
  assert.equal((await exceeded.service.usage("owner"))[0]?.exceeded, true);
  await exceeded.service.notifyCategoryUsage("owner", "école");
  assert.ok(JSON.stringify(exceeded.notifications).includes("client.budget.exceeded"));
  const half = fixture([{ amount: 0n, fractionalAtoms: 5000 }], "CATEGORY");
  await half.service.notifyCategoryUsage("owner", "école");
  assert.ok(JSON.stringify(half.notifications).includes("50 % atteint"));
});
void test("whole-only analytical splits cannot absorb or silently discard a remaining Ledger fraction", async () => {
  const splits = [{ transactionId: "tx", amount: 1n, category: "École", currencyCode: "XOF" }];
  await assert.rejects(
    fixture([{ amount: 1n, fractionalAtoms: 5000 }], "CATEGORY", 2n, splits).service.usage("owner"),
    /reconciliation/,
  );
  assert.equal(
    (
      await fixture([{ amount: 1n, fractionalAtoms: 5000 }], "PERIOD", 2n, splits).service.usage(
        "owner",
      )
    )[0]?.precisionVersion,
    2,
  );
});
void test("corrupt individual fractional magnitudes fail closed instead of manufacturing usage", async () => {
  for (const fractionalAtoms of [-1, 10000, 0.5, Number.NaN])
    await assert.rejects(fixture([{ amount: 1n, fractionalAtoms }]).service.usage("owner"));
});
