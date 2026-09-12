import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260921000000_add_transfer_receipts/migration.sql",
  import.meta.url,
);

void test("transfer receipts are linked, amount-checked and immutable", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TABLE "transfer_receipts"/);
  assert.match(sql, /"transfer_id" UUID NOT NULL/);
  assert.match(sql, /transfer_receipts_values_valid/);
  assert.match(sql, /transfer_receipts_immutable/);
});
