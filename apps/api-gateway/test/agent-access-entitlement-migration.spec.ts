/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260821010000_add_agent_access_entitlement/migration.sql",
  import.meta.url,
);

test("Agent access entitlement is scoped, revocable and backfilled", async () => {
  const sql = await readFile(migration, "utf8");

  assert.match(sql, /CREATE TABLE "entitlement_grants"/);
  assert.match(sql, /"code" VARCHAR\(100\) NOT NULL/);
  assert.match(sql, /"expires_at" TIMESTAMPTZ/);
  assert.match(sql, /"revoked_at" TIMESTAMPTZ/);
  assert.match(sql, /CREATE UNIQUE INDEX "entitlement_grants_active_scope_key"/);
  assert.match(sql, /WHERE "revoked_at" IS NULL/);
  assert.match(sql, /SELECT[\s\S]*"owner_user_id", 'agent\.access'/);
  assert.match(sql, /FROM "cash_agents"/);
});

test("Every self-service Agent route requires the canonical access entitlement", async () => {
  const controller = await readFile(
    new URL("../src/agent/agent.controller.ts", import.meta.url),
    "utf8",
  );
  const selfServiceRoutes = controller.match(/@(Get|Post)\("agent\/[^"]+"\)/g) ?? [];
  const entitlementGuards = controller.match(/@RequireAgentAccess\(\)/g) ?? [];

  assert.equal(selfServiceRoutes.length, 11);
  assert.equal(entitlementGuards.length, selfServiceRoutes.length);
});
