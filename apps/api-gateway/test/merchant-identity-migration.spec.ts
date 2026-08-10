import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260810030000_add_merchant_identity/migration.sql",
  import.meta.url,
);

void test("merchant identity is unique, settlement-linked and auditable", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /merchant_profiles_public_reference_key/);
  assert.match(migration, /merchant_profiles_owner_user_id_key/);
  assert.match(migration, /merchant_profiles_settlement_wallet_id_key/);
  assert.match(migration, /merchant_profiles_settlement_wallet_id_fkey/);
  assert.match(migration, /merchant_audit_immutable/);
  assert.doesNotMatch(migration, /DROP\s+(TABLE|COLUMN|TYPE)/i);
});
