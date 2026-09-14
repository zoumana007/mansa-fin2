import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";
import { TransactionCategoryService } from "../src/transaction-category/transaction-category.service.js";
const enabled = { allowed: true, servicingEnabled: true };
test("transaction categories remain private and only apply to an owned transaction", async () => {
  let where: unknown;
  const service = new TransactionCategoryService({ ledgerTransaction: { findFirst: (value: unknown) => { where = value; return Promise.resolve(null); } } } as never, { evaluateForClient: () => Promise.resolve(enabled) } as never);
  await assert.rejects(service.set("user-a", "transaction-a", "transport"), (error: unknown) => error instanceof ConflictException);
  assert.deepEqual(where, { where: { id: "transaction-a", createdByUserId: "user-a" }, select: { id: true } });
});

test("spending summary only aggregates posted debits from the owner's wallet", async () => {
  let entryQuery: unknown;
  const service = new TransactionCategoryService(
    { clientTransactionCategory: { findMany: () => Promise.resolve([{ transactionId: "transaction-a", category: "transport" }]) }, ledgerEntry: { findMany: (value: unknown) => { entryQuery = value; return Promise.resolve([{ transactionId: "transaction-a", amount: 1200n, currencyCode: "XOF" }]); } } } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.summary("user-a"), [{ category: "transport", currencyCode: "XOF", amount: "1200" }]);
  assert.deepEqual(entryQuery, { where: { status: "POSTED", direction: "DEBIT", account: { wallet: { ownerUserId: "user-a" } }, transaction: { createdByUserId: "user-a" } }, select: { transactionId: true, amount: true, currencyCode: true } });
});

test("period comparison separates the last thirty days from the preceding thirty days", async () => {
  const now = new Date("2027-03-01T00:00:00.000Z");
  let entryQuery: unknown;
  const service = new TransactionCategoryService(
    { ledgerEntry: { findMany: (value: unknown) => { entryQuery = value; return Promise.resolve([{ amount: 1_200n, currencyCode: "XOF", transaction: { effectiveAt: new Date("2027-02-15T00:00:00.000Z") } }, { amount: 800n, currencyCode: "XOF", transaction: { effectiveAt: new Date("2027-01-15T00:00:00.000Z") } }]); } } } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.periodComparison("user-a", now), [{ currencyCode: "XOF", currentAmount: "1200", previousAmount: "800", differenceAmount: "400" }]);
  assert.deepEqual(entryQuery, { where: { status: "POSTED", direction: "DEBIT", account: { wallet: { ownerUserId: "user-a" } }, transaction: { createdByUserId: "user-a", effectiveAt: { gte: new Date("2026-12-31T00:00:00.000Z"), lt: now } } }, select: { amount: true, currencyCode: true, transaction: { select: { effectiveAt: true } } } });
});
