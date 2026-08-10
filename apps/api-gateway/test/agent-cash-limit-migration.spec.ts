import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260810010000_add_cash_limit_rules/migration.sql",
  import.meta.url,
);

void test("cash transaction limits are versioned, governed and snapshotted", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /cash_limit_rules_operation_type_country_code_currency_code__key/);
  assert.match(migration, /cash_limit_rules_one_active_context_key/);
  assert.match(migration, /cash_limit_rules_values_valid/);
  assert.match(migration, /cash_limit_rules_immutable/);
  assert.match(migration, /ALTER TABLE "cash_deposits"[\s\S]*"limit_rule_id"/);
  assert.match(
    migration,
    /ALTER TABLE "cash_withdrawal_authorizations"[\s\S]*"limit_rule_version"/,
  );
  assert.match(migration, /ALTER TABLE "cash_withdrawals"[\s\S]*"limit_rule_id"/);
  assert.match(migration, /limits\.policy\.approve/);
  assert.doesNotMatch(migration, /DROP\s+(TABLE|COLUMN|TYPE)/i);
});
