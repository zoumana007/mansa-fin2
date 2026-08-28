/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260822040000_add_pay_operating_context_control/migration.sql",
  import.meta.url,
);

test("operating contexts are draft by default and maker-checker controlled", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /ALTER COLUMN "status" SET DEFAULT 'DRAFT'/);
  assert.match(migration, /independent checker required/);
  assert.match(migration, /independent activator required/);
  assert.match(migration, /invalid operating context transition/);
  assert.doesNotMatch(migration, /INSERT INTO "pay_operating_contexts"/);
});

test("method capabilities and organization entitlements are hard-gated", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  for (const gate of [
    "country_ready",
    "legal_ready",
    "compliance_ready",
    "risk_ready",
    "pricing_ready",
    "provider_ready",
  ])
    assert.match(migration, new RegExp(`"${gate}"`));
  assert.match(migration, /method_capability_id/);
  assert.match(migration, /'PILOT', 'LIMITED'/);
  assert.match(migration, /pay_organization_entitlements_one_active_level_key/);
  assert.match(migration, /independent entitlement checker required/);
  assert.match(migration, /pay_entitlement_audit_trigger/);
});

test("PaymentRequest receives immutable decision references without financial posting", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /operating_context_policy_version/);
  assert.match(migration, /method_capability_snapshot/);
  assert.match(migration, /organization_entitlement_snapshot/);
  assert.doesNotMatch(migration, /INSERT INTO "payments"|INSERT INTO "ledger_/);
});
