/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const controllerUrl = new URL("../src/pay/pay-operating-context.controller.ts", import.meta.url);
const permissionsUrl = new URL("../src/pay/permissions.ts", import.meta.url);
const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260822050000_add_pay_operating_context_transition_reason/migration.sql",
  import.meta.url,
);

test("every operating context lifecycle route has its own permission", async () => {
  const [controller, permissions] = await Promise.all([
    readFile(controllerUrl, "utf8"),
    readFile(permissionsUrl, "utf8"),
  ]);
  for (const action of ["Read", "Create", "Submit", "Approve", "Activate", "Suspend", "Retire"])
    assert.match(controller, new RegExp(`PAY_PERMISSIONS\\.operatingContext${action}`));
  for (const code of ["read", "create", "submit", "approve", "activate", "suspend", "retire"])
    assert.match(permissions, new RegExp(`pay\\.operating_context\\.${code}`));
});

test("transition reasons are persisted into the immutable database audit", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /last_change_reason/);
  assert.match(migration, /NEW\.last_change_reason/);
  assert.match(migration, /pay_foundation_audit/);
  assert.doesNotMatch(migration, /INSERT INTO "payments"|INSERT INTO "ledger_/);
});
