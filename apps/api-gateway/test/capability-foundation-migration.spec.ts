import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationPath = new URL(
  "../../../database/prisma/migrations/20261001000000_add_capability_decision_foundation/migration.sql",
  import.meta.url,
);

void test("capability foundation separates published decisions from readiness gates", async () => {
  const sql = await readFile(migrationPath, "utf8");

  assert.match(sql, /CREATE TABLE "capability_definitions"/);
  assert.match(sql, /CREATE TABLE "capability_rules"/);
  assert.match(sql, /"new_operations_enabled" BOOLEAN NOT NULL DEFAULT false/);
  assert.match(sql, /"servicing_enabled" BOOLEAN NOT NULL DEFAULT false/);
  assert.match(sql, /"legal_ready" BOOLEAN NOT NULL DEFAULT false/);
  assert.match(sql, /"compliance_ready" BOOLEAN NOT NULL DEFAULT false/);
  assert.match(sql, /"priority" INTEGER NOT NULL DEFAULT 0/);
  assert.match(sql, /CREATE UNIQUE INDEX "capability_rules_capability_id_version_key"/);
});
