import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("physical inventory counts preserve snapshots, variance and terminal history", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260831030000_add_inventory_physical_counts/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE "inventory_count_sessions"/);
  assert.match(migration, /CREATE TABLE "inventory_count_lines"/);
  assert.match(migration, /expected_quantity/);
  assert.match(migration, /variance_quantity.*counted_quantity.*expected_quantity/s);
  assert.match(migration, /validated inventory counts are immutable/);
  assert.match(migration, /final inventory count lines are immutable/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("count validation is tenant scoped, serializable, audited and movement backed", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant-inventory.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /merchantProfileId: merchant\.id/);
  assert.match(source, /status !== "REVIEW"/);
  assert.match(source, /isolationLevel: "Serializable"/);
  assert.match(source, /type: "INVENTORY"/);
  assert.match(source, /merchant\.inventory\.count\.validate/);
  assert.match(source, /Inventory balance was modified during validation/);
  assert.match(source, /return this\.serializeBigInts\([\s\S]*status: "REVIEW"/);
});
