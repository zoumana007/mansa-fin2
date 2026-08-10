/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260810080000_add_merchant_qr_lifecycle/migration.sql",
  import.meta.url,
);

test("merchant QR cancellation is state-consistent and separately authorized", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /merchant_qr_codes_cancellation_valid/);
  assert.match(migration, /merchant\.qr\.read/);
  assert.match(migration, /merchant\.qr\.cancel/);
  assert.match(migration, /"status" = 'CANCELLED' AND "cancelled_at" IS NOT NULL/);
});
