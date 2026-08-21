/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260822020000_add_pay_operator_access/migration.sql",
  import.meta.url,
);

test("MANSA Pay operator access is tenant-bound, scoped and backfilled", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /CREATE TABLE "pay_organization_members"/);
  assert.match(migration, /CREATE TABLE "pay_organization_member_store_scopes"/);
  assert.match(migration, /CREATE TABLE "pay_operator_sessions"/);
  assert.match(migration, /'OWNER', 'ORGANIZATION', 'ACTIVE'/);
  assert.match(migration, /pay\.organization\.member\.backfill/);
  assert.match(migration, /member\."environment", NULL, 'pay\.organization\.member\.backfill'/);
  assert.match(migration, /pay_member_scope_valid/);
  assert.match(migration, /TG_TABLE_NAME = 'pay_organization_members'/);
  assert.match(migration, /operator session is outside member authority/);
  assert.match(migration, /NEW\."status" = 'ACTIVE' AND NOT EXISTS/);
});

test("membership and session lifecycle are database-enforced", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /pay_organization_members_lifecycle_valid/);
  assert.match(migration, /pay_operator_sessions_lifecycle_valid/);
  assert.match(migration, /pay_operator_sessions_active_member_key/);
  assert.match(migration, /pay_operator_sessions_active_register_key/);
  assert.match(migration, /pay_operator_sessions_terminal_binding_id_organization_id__fkey/);
  assert.doesNotMatch(migration, /(?:DROP TABLE|DROP COLUMN|TRUNCATE)/);
});

test("MANSA Pay endpoints require fine-grained permissions", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  for (const permission of ["pay.organization.read", "pay.terminal.bind", "pay.operator.session"])
    assert.match(migration, new RegExp(permission.replace(".", "\\.")));
});
