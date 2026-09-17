import assert from "node:assert/strict";
import test from "node:test";
import { TransactionCategoryService } from "../src/transaction-category/transaction-category.service.js";

void test("summary applies a transaction allocation once across multiple debit entries", async () => {
  const service = new TransactionCategoryService(
    {
      clientTransactionCategory: {
        findMany: () => Promise.resolve([{ transactionId: "tx", category: "Ancienne" }]),
      },
      clientTransactionCategorySplit: {
        findMany: () =>
          Promise.resolve([
            { transactionId: "tx", category: "Maison", amount: 60n, currencyCode: "XOF" },
            { transactionId: "tx", category: "Loisirs", amount: 40n, currencyCode: "XOF" },
          ]),
      },
      ledgerEntry: {
        findMany: () =>
          Promise.resolve([
            { transactionId: "tx", amount: 70n, currencyCode: "XOF" },
            { transactionId: "tx", amount: 30n, currencyCode: "XOF" },
            { transactionId: "other", amount: 20n, currencyCode: "EUR" },
          ]),
      },
    } as never,
    {
      evaluateForClient: () => Promise.resolve({ allowed: true, servicingEnabled: true }),
    } as never,
  );
  assert.deepEqual(await service.summary("owner"), [
    { category: "Loisirs", currencyCode: "XOF", amount: "40" },
    { category: "Maison", currencyCode: "XOF", amount: "60" },
    { category: "Non catégorisé", currencyCode: "EUR", amount: "20" },
  ]);
});

void test("invalid allocations preserve ledger totals and never introduce negative category totals", async () => {
  for (const allocations of [
    [{ category: "Maison", amount: 99n, currencyCode: "XOF" }],
    [{ category: "Maison", amount: 100n, currencyCode: "EUR" }],
    [
      { category: "Maison", amount: 110n, currencyCode: "XOF" },
      { category: "Loisirs", amount: -10n, currencyCode: "XOF" },
    ],
  ]) {
    const service = new TransactionCategoryService(
      {
        clientTransactionCategory: {
          findMany: () => Promise.resolve([{ transactionId: "tx", category: "Transport" }]),
        },
        clientTransactionCategorySplit: {
          findMany: () =>
            Promise.resolve(allocations.map((line) => ({ ...line, transactionId: "tx" }))),
        },
        ledgerEntry: {
          findMany: () =>
            Promise.resolve([{ transactionId: "tx", amount: 100n, currencyCode: "XOF" }]),
        },
      } as never,
      {
        evaluateForClient: () => Promise.resolve({ allowed: true, servicingEnabled: true }),
      } as never,
    );
    assert.deepEqual(await service.summary("owner"), [
      { category: "Transport", currencyCode: "XOF", amount: "100" },
    ]);
  }
});

void test("summary keeps currencies separate and preserves amounts above Number precision", async () => {
  const amount = 9007199254740993n;
  const service = new TransactionCategoryService(
    {
      clientTransactionCategory: { findMany: () => Promise.resolve([]) },
      clientTransactionCategorySplit: { findMany: () => Promise.resolve([]) },
      ledgerEntry: {
        findMany: () =>
          Promise.resolve([
            { transactionId: "tx", amount, currencyCode: "XOF" },
            { transactionId: "tx", amount: 7n, currencyCode: "XOF" },
            { transactionId: "tx", amount: 20n, currencyCode: "EUR" },
          ]),
      },
    } as never,
    {
      evaluateForClient: () => Promise.resolve({ allowed: true, servicingEnabled: true }),
    } as never,
  );
  const result = await service.summary("owner");
  assert.equal(result.length, 2);
  assert.equal(result.find((line) => line.currencyCode === "XOF")?.amount, "9007199254741000");
  assert.equal(result.find((line) => line.currencyCode === "EUR")?.amount, "20");
});
