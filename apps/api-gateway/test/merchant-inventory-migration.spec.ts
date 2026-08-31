import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("inventory foundation separates balances from immutable movements", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260831020000_add_inventory_foundation/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE "inventory_locations"/);
  assert.match(migration, /CREATE TABLE "inventory_balances"/);
  assert.match(migration, /CREATE TABLE "inventory_movements"/);
  assert.match(migration, /inventory_balances_nonnegative/);
  assert.match(migration, /merchant_profile_id.*location_id.*stock_key/);
  assert.match(migration, /merchant\.inventory\.read/);
  assert.match(migration, /merchant\.inventory\.manage/);
  assert.match(migration, /idempotency_key_hash/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("inventory writes are tenant scoped, versioned, justified and audited", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant-inventory.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /merchantProfileId: merchant\.id/);
  assert.match(source, /version: current\.version/);
  assert.match(source, /Inventory quantity cannot become negative/);
  assert.match(source, /requires a reason/);
  assert.match(source, /merchant\.inventory\.movement\.create/);
  assert.match(source, /Idempotency-Key header is required/);
  assert.match(source, /already used with another payload/);
  assert.match(source, /requires a negative quantity/);
  assert.match(source, /inventoryMovement\.create/);
  assert.doesNotMatch(source, /inventoryMovement\.(update|delete)/);
});

void test("only products and their owned variants can receive stock", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant-inventory.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /type: "PRODUCT"/);
  assert.match(source, /catalogItemId: item\.id/);
  assert.match(source, /Stockable catalog variant not found/);
});

void test("inventory thresholds are tenant scoped, versioned and server-derived", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant-inventory.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /merchant\.inventory\.thresholds\.update/);
  assert.match(source, /Minimum inventory threshold cannot exceed maximum/);
  assert.match(source, /version: input\.expectedVersion/);
  assert.match(source, /"OUT_OF_STOCK"/);
  assert.match(source, /"LOW_STOCK"/);
  assert.match(source, /"OVERSTOCK"/);
  assert.match(source, /availableQuantity <= balance\.minimumQuantity/);
  assert.match(source, /availableQuantity > balance\.maximumQuantity/);
});
