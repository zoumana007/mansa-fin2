/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260822000000_add_mansa_pay_foundation/migration.sql",
  import.meta.url,
);
const schemaUrl = new URL("../../../database/prisma/schema.prisma", import.meta.url);

test("MANSA Pay foundation is additive and keeps Payment separate from PaymentRequest", async () => {
  const [migration, schema] = await Promise.all([
    readFile(migrationUrl, "utf8"),
    readFile(schemaUrl, "utf8"),
  ]);

  for (const table of [
    "pay_organizations",
    "pay_stores",
    "pay_registers",
    "pay_terminals",
    "pay_terminal_bindings",
    "payment_requests",
    "pay_foundation_audit",
  ]) {
    assert.match(migration, new RegExp(`CREATE TABLE "${table}"`));
  }
  assert.match(schema, /model PaymentRequest[\s\S]*payment\s+Payment\?/);
  assert.doesNotMatch(migration, /DROP (?:TABLE|COLUMN|TYPE)/);
});

test("PaymentRequest enforces tenant and environment-scoped idempotence", async () => {
  const migration = await readFile(migrationUrl, "utf8");

  assert.match(
    migration,
    /payment_requests_organization_id_environment_idempotency_ke_key[^\n]*organization_id[^\n]*environment[^\n]*idempotency_key/,
  );
  assert.match(migration, /payment_requests_values_valid[\s\S]*"amount" > 0/);
  assert.match(migration, /"expires_at" > "created_at"/);
  assert.match(migration, /payment_requests_store_id_organization_id_environment_fkey/);
  assert.match(migration, /payment_requests_requested_terminal_id_organization_id_env_fkey/);
  assert.match(migration, /payment_requests_actual_terminal_id_organization_id_enviro_fkey/);
  assert.match(migration, /payment_requests_terminal_binding_id_organization_id_envir_fkey/);
  assert.match(migration, /payment_requests_payment_id_environment_fkey/);
});

test("terminal binding and audit invariants are database-enforced", async () => {
  const migration = await readFile(migrationUrl, "utf8");

  assert.match(migration, /pay_terminal_bindings_active_register_terminal_key/);
  assert.match(migration, /WHERE "status" IN \('PENDING', 'ACTIVE'\)/);
  assert.match(migration, /pay_terminal_bindings_dates_valid/);
  assert.match(migration, /trust_status[^;]*TRUSTED[^;]*READY[^;]*BUSY/);
  assert.match(migration, /pay_foundation_audit_organization_id_environment_fkey/);
  assert.match(migration, /pay_foundation_audit_immutable/);
  assert.match(migration, /MANSA Pay foundation audit is immutable/);
});

test("canonical uncertain and terminal trust states are represented", async () => {
  const migration = await readFile(migrationUrl, "utf8");

  assert.match(migration, /ALTER TYPE "PaymentStatus" ADD VALUE 'UNKNOWN'/);
  assert.match(migration, /PaymentRequestStatus[\s\S]*'UNKNOWN'/);
  assert.match(
    migration,
    /PaymentRequestStatus[\s\S]*'ROUTING'[\s\S]*'SENT_TO_TERMINAL'[\s\S]*'WAITING_FOR_CUSTOMER'[\s\S]*'SUCCEEDED'/,
  );
  assert.match(migration, /TerminalStatus[\s\S]*'NETWORK_DEGRADED'[\s\S]*'RETIRED'/);
  assert.match(migration, /TerminalTrustStatus[\s\S]*'QUARANTINED'[\s\S]*'REVOKED'/);
});
