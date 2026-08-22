/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260822030000_add_payment_request_api_context/migration.sql",
  import.meta.url,
);

test("PaymentRequest API is session-bound without forcing legacy rows", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /ADD COLUMN "operator_session_id" UUID/);
  assert.match(migration, /payment_requests_operator_session_id_organization_id_envir_fkey/);
  assert.match(migration, /payment_requests_operating_context_id_organization_id_envi_fkey/);
  assert.match(migration, /pay_operator_sessions_id_organization_id_environment_regist_key/);
  assert.match(migration, /pay_operating_contexts_id_organization_id_environment_count_key/);
  assert.doesNotMatch(migration, /UPDATE "payment_requests"/);
});

test("operating context is authoritative, versioned and unique while active", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(
    migration,
    /ALTER TABLE "pay_operating_contexts" ALTER COLUMN "allowed_payment_methods" SET NOT NULL/,
  );
  assert.match(migration, /pay_operating_contexts_values_valid/);
  assert.match(migration, /pay_operating_contexts_one_active_key/);
  assert.match(migration, /WHERE "status" = 'ACTIVE'/);
  assert.doesNotMatch(migration, /INSERT INTO "pay_operating_contexts"/);
});

test("PaymentRequest permissions are fine-grained and no financial table is posted", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  for (const permission of [
    "pay.payment_request.create",
    "pay.payment_request.read",
    "pay.payment_request.cancel",
  ])
    assert.match(migration, new RegExp(permission.replaceAll(".", "\\.")));
  assert.doesNotMatch(
    migration,
    /(?:INSERT INTO|UPDATE) "(?:payments|ledger_transactions|ledger_entries)"/,
  );
});
