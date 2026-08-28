/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260822060000_version_pay_organization_entitlements/migration.sql",
  import.meta.url,
);

test("entitlements preserve historical versions and tenant-scoped idempotency", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /DROP INDEX .*organization_id_environment_m_key/);
  assert.match(migration, /idempotency_key/);
  assert.match(migration, /request_hash/);
  assert.match(migration, /method_capability_id.*version/s);
  assert.match(migration, /legacy:/);
  assert.doesNotMatch(migration, /DELETE FROM "pay_organization_entitlements"/);
});
