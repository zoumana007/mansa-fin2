import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260810000000_add_cash_receipts/migration.sql",
  import.meta.url,
);

void test("cash receipts are operation-linked, verifiable and immutable", async () => {
  const migration = await readFile(migrationUrl, "utf8");

  assert.match(migration, /CREATE TABLE "cash_receipts"/);
  assert.match(migration, /cash_receipts_verification_code_key/);
  assert.match(migration, /cash_receipts_cash_deposit_id_key/);
  assert.match(migration, /cash_receipts_cash_withdrawal_id_key/);
  assert.match(migration, /cash_receipts_values_valid/);
  assert.match(migration, /cash_receipts_immutable/);
  assert.match(migration, /agent\.receipt\.read/);
});
