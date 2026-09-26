import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20261105000000_add_subscription_billing_foundation/migration.sql",
  import.meta.url,
);

void test("subscription foundation is additive and preserves Ledger as the financial owner", async () => {
  const sql = await readFile(migration, "utf8");

  assert.match(sql, /CREATE TABLE "subscription_plans"/);
  assert.match(sql, /CREATE TABLE "subscriptions"/);
  assert.match(sql, /CREATE TABLE "subscription_invoices"/);
  assert.match(sql, /REFERENCES "ledger_transactions"\("id"\) ON DELETE RESTRICT/);
  assert.doesNotMatch(sql, /INSERT INTO "ledger|UPDATE "ledger|DELETE FROM|TRUNCATE/i);
});
