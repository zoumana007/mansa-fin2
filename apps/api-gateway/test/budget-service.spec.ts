/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";
import { BudgetService, budgetAlertThreshold } from "../src/budget/budget.service.js";

const enabled = { allowed: true, newOperationsEnabled: true };

test("budget alert thresholds select only the highest reached threshold", () => {
  assert.equal(budgetAlertThreshold(499n, 1_000n), null);
  assert.equal(budgetAlertThreshold(750n, 1_000n), "75");
  assert.equal(budgetAlertThreshold(1_000n, 1_000n), "100");
  assert.equal(budgetAlertThreshold(1_001n, 1_000n), "EXCEEDED");
});

test("a category update produces one private idempotent budget alert at the reached threshold", async () => {
  const notifications: unknown[] = [];
  const service = new BudgetService(
    {
      clientBudget: { findMany: (query: { select?: unknown }) => Promise.resolve(query.select === undefined ? [{ id: "budget-a", walletId: "wallet-a", scope: "CATEGORY", scopeValue: "transport", currencyCode: "XOF", limitAmount: 1_000n, periodStart: new Date("2027-01-01T00:00:00.000Z"), periodEnd: new Date("2027-02-01T00:00:00.000Z"), status: "ACTIVE" }] : [{ id: "budget-a", title: "Transport", scopeValue: "transport", wallet: { countryCode: "ML", environment: "test" } }]) },
      clientTransactionCategory: { findMany: () => Promise.resolve([{ transactionId: "transaction-a", category: "transport" }]) },
      ledgerEntry: { findMany: () => Promise.resolve([{ transactionId: "transaction-a", amount: 900n, currencyCode: "XOF", account: { wallet: { id: "wallet-a" } }, transaction: { effectiveAt: new Date("2027-01-15T00:00:00.000Z") } }]) },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
    { create: (input: unknown) => { notifications.push(input); return Promise.resolve({}); } } as never,
  );
  await service.notifyCategoryUsage("user-a", "transport");
  assert.deepEqual(notifications, [{ recipientUserId: "user-a", type: "client.budget.threshold", category: "REMINDER", priority: "NORMAL", sensitivity: "PRIVATE", title: "Budget Transport : 90 % atteint", body: "Votre budget approche de son plafond.", locale: "fr-FR", countryCode: "ML", environment: "test", idempotencyKey: "budget-alert:budget-a:90", source: "client-budget", businessReference: "budget-a", metadata: { budgetId: "budget-a", threshold: "90" } }]);
});

test("budgets are owner-scoped and cannot bypass disabled creation", async () => {
  let query: unknown;
  const service = new BudgetService(
    { clientBudget: { findMany: (value: unknown) => { query = value; return Promise.resolve([]); }, create: () => Promise.resolve({}) } } as never,
    { evaluateForClient: () => Promise.resolve({ ...enabled, newOperationsEnabled: false }) } as never,
  );
  assert.deepEqual(await service.list("user-a"), []);
  assert.deepEqual(query, { where: { ownerUserId: "user-a" }, orderBy: { createdAt: "desc" } });
  await assert.rejects(service.create("user-a", { title: "Transport", scope: "CATEGORY", walletId: "wallet-a", currencyCode: "XOF", limitAmount: "12000", periodStart: "2027-01-01T00:00:00.000Z", periodEnd: "2027-02-01T00:00:00.000Z" }), (error: unknown) => error instanceof ConflictException);
});

test("budgets reject non-positive limits and inverted periods", async () => {
  const service = new BudgetService({ clientBudget: { create: () => Promise.resolve({}) } } as never, { evaluateForClient: () => Promise.resolve(enabled) } as never);
  await assert.rejects(service.create("user-a", { title: "Transport", scope: "CATEGORY", walletId: "wallet-a", currencyCode: "XOF", limitAmount: "0", periodStart: "2027-02-01T00:00:00.000Z", periodEnd: "2027-01-01T00:00:00.000Z" }), (error: unknown) => error instanceof ConflictException);
});

test("an archived budget is terminal and every transition remains owner-scoped", async () => {
  let query: unknown;
  const service = new BudgetService(
    { clientBudget: { findFirst: (value: unknown) => { query = value; return Promise.resolve({ id: "budget-a", status: "ARCHIVED" }); }, update: () => Promise.resolve({}) } } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  await assert.rejects(service.updateStatus("user-a", "budget-a", "ACTIVE"), (error: unknown) => error instanceof ConflictException);
  assert.deepEqual(query, { where: { id: "budget-a", ownerUserId: "user-a" } });
});

test("category and period budget usage only count the owner's posted debits in their period and currency", async () => {
  let ledgerQuery: unknown;
  const service = new BudgetService(
    {
      clientBudget: { findMany: () => Promise.resolve([{ id: "budget-a", walletId: "wallet-a", scope: "CATEGORY", scopeValue: "Transport", currencyCode: "XOF", limitAmount: 2_000n, periodStart: new Date("2027-01-01T00:00:00.000Z"), periodEnd: new Date("2027-02-01T00:00:00.000Z"), status: "ACTIVE" }, { id: "budget-b", walletId: "wallet-a", scope: "PERIOD", scopeValue: null, currencyCode: "XOF", limitAmount: 1_500n, periodStart: new Date("2027-01-01T00:00:00.000Z"), periodEnd: new Date("2027-02-01T00:00:00.000Z"), status: "ACTIVE" }]) },
      clientTransactionCategory: { findMany: () => Promise.resolve([{ transactionId: "transaction-a", category: "transport" }, { transactionId: "transaction-b", category: "transport" }]) },
      ledgerEntry: { findMany: (value: unknown) => { ledgerQuery = value; return Promise.resolve([{ transactionId: "transaction-a", amount: 1_200n, currencyCode: "XOF", account: { wallet: { id: "wallet-a" } }, transaction: { effectiveAt: new Date("2027-01-15T00:00:00.000Z") } }, { transactionId: "transaction-b", amount: 900n, currencyCode: "XOF", account: { wallet: { id: "wallet-a" } }, transaction: { effectiveAt: new Date("2027-02-02T00:00:00.000Z") } }]); } },
    } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.usage("user-a"), [{ budgetId: "budget-a", limitAmount: "2000", spentAmount: "1200", remainingAmount: "800", exceeded: false }, { budgetId: "budget-b", limitAmount: "1500", spentAmount: "1200", remainingAmount: "300", exceeded: false }]);
  assert.deepEqual(ledgerQuery, {
    where: { status: "POSTED", direction: "DEBIT", account: { wallet: { id: { in: ["wallet-a"] }, ownerUserId: "user-a" } }, transaction: { createdByUserId: "user-a" } },
    select: { transactionId: true, amount: true, currencyCode: true, account: { select: { wallet: { select: { id: true } } } }, transaction: { select: { effectiveAt: true } } },
  });
});

test("budget creation verifies the active owned wallet and its currency", async () => {
  let walletQuery: unknown;
  let createInput: unknown;
  const service = new BudgetService(
    { wallet: { findFirst: (value: unknown) => { walletQuery = value; return Promise.resolve({ id: "wallet-a", currencyCode: "XOF" }); } }, clientBudget: { create: (value: unknown) => { createInput = value; return Promise.resolve({}); } } } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  await service.create("user-a", { title: "Transport", scope: "CATEGORY", scopeValue: "transport", walletId: "wallet-a", currencyCode: "XOF", limitAmount: "12000", periodStart: "2027-01-01T00:00:00.000Z", periodEnd: "2027-02-01T00:00:00.000Z" });
  assert.deepEqual(walletQuery, { where: { id: "wallet-a", ownerUserId: "user-a", status: "ACTIVE" }, select: { id: true, currencyCode: true } });
  assert.match(JSON.stringify(createInput, (_, value) => typeof value === "bigint" ? value.toString() : value), /"walletId":"wallet-a"/);
});
