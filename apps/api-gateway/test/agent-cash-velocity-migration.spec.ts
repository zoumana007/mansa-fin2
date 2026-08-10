import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260810020000_add_cash_daily_velocity/migration.sql",
  import.meta.url,
);

void test("cash daily counters are atomic and cannot reset on a rule version change", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /daily_amount_limit/);
  assert.match(migration, /daily_count_limit/);
  assert.match(migration, /time_zone/);
  assert.match(
    migration,
    /UNIQUE INDEX[\s\S]*"wallet_id", "operation_type", "country_code", "currency_code", "environment", "window_date"/,
  );
  assert.doesNotMatch(migration, /UNIQUE INDEX[^\n]*"limit_rule_id"/);
  assert.match(migration, /cash_limit_counters_values_valid/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION protect_cash_limit_rule/);
  assert.doesNotMatch(migration, /DROP\s+(TABLE|COLUMN|TYPE)/i);
});
