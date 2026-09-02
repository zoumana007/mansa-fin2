import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260902030000_add_order_stock_reservations/migration.sql",
  import.meta.url,
);
const serviceUrl = new URL("../src/merchant/merchant-order-stock.service.ts", import.meta.url);
const controllerUrl = new URL("../src/merchant/merchant-order.controller.ts", import.meta.url);
const consumptionMigrationUrl = new URL(
  "../../../database/prisma/migrations/20260902040000_add_order_stock_consumption/migration.sql",
  import.meta.url,
);

void test("stock reservations are order-bound, expiring and database constrained", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /InventoryReservationStatus.*ACTIVE.*RELEASED.*EXPIRED.*CONSUMED/s);
  assert.match(migration, /inventory_reservations_order_id_key/);
  assert.match(migration, /inventory_reservation_lines_quantity_check/);
  assert.match(migration, /inventory_reservations_release_check/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("reservation moves stock atomically without touching payment or Ledger", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /availableQuantity: \{ gte: line\.quantity \}/);
  assert.match(source, /availableQuantity: \{ decrement: line\.quantity \}/);
  assert.match(source, /reservedQuantity: \{ increment: line\.quantity \}/);
  assert.match(source, /reservedQuantity: \{ decrement: line\.quantity \}/);
  assert.match(source, /isolationLevel: "Serializable"/);
  assert.match(source, /catalogItem\.type === "PRODUCT"/);
  assert.doesNotMatch(source, /(?:database|prisma)\.payment|ledger/i);
});

void test("reservation endpoints require inventory authority and idempotency", async () => {
  const source = await readFile(controllerUrl, "utf8");
  assert.equal(source.match(/MERCHANT_PERMISSIONS\.inventoryManage/g)?.length, 3);
  assert.match(source, /:id\/stock-reservation/);
  assert.match(source, /:id\/stock-reservation\/consume/);
  assert.equal(source.match(/@Headers\("idempotency-key"\)/g)?.length, 5);
});

void test("a ready order consumes reserved stock exactly once", async () => {
  const [source, migration] = await Promise.all([
    readFile(serviceUrl, "utf8"),
    readFile(consumptionMigrationUrl, "utf8"),
  ]);
  assert.match(source, /reservation\.order\.status !== "READY"/);
  assert.match(source, /reservedQuantity: \{ decrement: line\.quantity \}/);
  assert.match(source, /status: "CONSUMED"/);
  assert.match(source, /consumeKeyHash === keyHash/);
  assert.match(source, /"SALE"/);
  assert.doesNotMatch(source, /(?:database|prisma)\.payment|ledger/i);
  assert.match(migration, /inventory_reservations_resolution_check/);
  assert.match(migration, /"status" = 'CONSUMED'/);
});
