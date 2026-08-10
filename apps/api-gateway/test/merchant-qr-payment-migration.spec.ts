/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260810060000_add_merchant_qr_payment/migration.sql",
  import.meta.url,
);

test("QR payment consumption is unique, payment-linked and database-guarded", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /ALTER TYPE "PaymentType" ADD VALUE 'QR'/);
  assert.match(migration, /merchant_qr_codes_payment_id_key/);
  assert.match(migration, /merchant_qr_codes_payment_id_fkey/);
  assert.match(migration, /merchant_qr_codes_consumption_valid/);
});
