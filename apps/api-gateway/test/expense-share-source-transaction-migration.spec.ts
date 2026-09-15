import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260923000000_link_expense_shares_to_source_transaction/migration.sql",
  import.meta.url,
);

void test("expense shares can be linked once to a ledger transaction without rewriting prior shares", async () => {
  const sql = await readFile(migration, "utf8");

  assert.match(sql, /ADD COLUMN "source_transaction_id" UUID/);
  assert.match(sql, /REFERENCES "ledger_transactions"\("id"\) ON DELETE RESTRICT/);
  assert.match(
    sql,
    /CREATE UNIQUE INDEX "expense_shares_creator_user_id_source_transaction_id_key"/,
  );
  assert.doesNotMatch(sql, /DELETE FROM|TRUNCATE|DROP TABLE/i);
});
