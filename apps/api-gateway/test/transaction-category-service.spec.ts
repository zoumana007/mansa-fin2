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
