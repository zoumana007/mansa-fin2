import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260810050000_add_dynamic_merchant_qr/migration.sql",
  import.meta.url,
);
const idempotencyMigrationUrl = new URL(
  "../../../database/prisma/migrations/20260829000000_scope_merchant_qr_idempotency/migration.sql",
  import.meta.url,
);
void test("dynamic merchant QR is unique, expiring and merchant-linked", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /merchant_qr_codes_transaction_reference_key/);
  assert.match(migration, /merchant_qr_codes_nonce_hash_key/);
  assert.match(migration, /merchant_qr_codes_values_valid/);
  assert.match(migration, /merchant_qr_codes_merchant_profile_id_fkey/);
});
void test("merchant QR idempotency is scoped to the merchant", async () => {
  const migration = await readFile(idempotencyMigrationUrl, "utf8");
  assert.match(migration, /ADD COLUMN "request_hash" CHAR\(64\)/);
  assert.match(migration, /DROP INDEX "merchant_qr_codes_transaction_reference_key"/);
  assert.match(migration, /merchant_qr_codes_merchant_tx_ref_key/);
});
