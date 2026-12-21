import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("protected balance migration is additive, exact, scoped and fails closed on legacy data", async () => {
  const sql = await readFile(
    new URL(
      "../../../database/prisma/migrations/20270204000000_protect_client_and_agent_ledger_balances/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(sql, /BEGIN;/);
  assert.match(sql, /SET LOCAL lock_timeout = '2s'/);
  assert.match(sql, /SET LOCAL statement_timeout = '5s'/);
  assert.match(sql, /UPDATE ledger_accounts SET status = status/);
  assert.match(sql, /owner_user_id IS NOT NULL/);
  assert.match(sql, /FROM cash_agent_float_accounts/);
  assert.match(sql, /e\.amount::numeric \* 10000 \+ e\.fractional_atoms/);
  assert.match(sql, /IF balance_atoms < 0/);
  assert.match(sql, /ERRCODE = '23514'/);
  assert.match(sql, /pre-existing negative protected ledger balance requires reconciliation/);
  assert.match(
    sql,
    /CREATE CONSTRAINT TRIGGER ledger_protected_balance_commit[\s\S]*?DEFERRABLE INITIALLY DEFERRED/,
  );
  for (const name of ["wallet_protected_balance_commit", "agent_float_protected_balance_commit"])
    assert.ok(sql.includes(name));
  assert.doesNotMatch(sql, /\b(?:DROP|TRUNCATE|DISABLE\s+TRIGGER)\b/i);
  assert.doesNotMatch(sql, /UPDATE\s+(?:ledger_entries|ledger_transactions)\b/i);
  assert.match(sql, /COMMIT;/);
});
