/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260810070000_add_qr_payment_receipts/migration.sql",
  import.meta.url,
);

test("QR payment receipts are unique, verifiable, immutable and owner-linked", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /payment_receipts_payment_id_key/);
  assert.match(migration, /payment_receipts_verification_code_key/);
  assert.match(migration, /payment_receipts_values_valid/);
  assert.match(migration, /payment_receipts_immutable/);
  assert.match(migration, /payment_receipts_payer_user_id_fkey/);
  assert.match(migration, /payment_receipts_merchant_profile_id_fkey/);
});
