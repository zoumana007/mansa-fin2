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
