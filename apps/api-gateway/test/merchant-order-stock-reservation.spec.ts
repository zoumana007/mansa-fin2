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
const expiryMigrationUrl = new URL(
  "../../../database/prisma/migrations/20260902050000_add_reservation_expiry_runs/migration.sql",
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
  assert.equal(source.match(/MERCHANT_PERMISSIONS\.inventoryManage/g)?.length, 4);
  assert.match(source, /:id\/stock-reservation/);
  assert.match(source, /:id\/stock-reservation\/consume/);
  assert.match(source, /stock-reservations\/expire-due/);
  assert.equal(source.match(/@Headers\("idempotency-key"\)/g)?.length, 8);
});

void test("due reservations are claimed, released and replayable in bounded batches", async () => {
  const [source, migration] = await Promise.all([
    readFile(serviceUrl, "utf8"),
    readFile(expiryMigrationUrl, "utf8"),
  ]);
  assert.match(source, /expiresAt: \{ lte: cutoffAt \}/);
  assert.match(source, /take: input\.limit/);
  assert.match(source, /status: "ACTIVE",\s+version: reservation\.version/s);
  assert.match(source, /status: "EXPIRED"/);
  assert.match(source, /availableQuantity: \{ increment: line\.quantity \}/);
  assert.match(source, /inventoryReservationExpiryRun\.create/);
  assert.match(source, /isolationLevel: "Serializable"/);
  assert.match(migration, /requested_limit" BETWEEN 1 AND 100/);
  assert.match(migration, /processed_count" >= 0/);
  assert.doesNotMatch(source, /(?:database|prisma)\.payment|ledger/i);
});

void test("expiry derives merchant authority from the session and scopes database operations", async () => {
  const [controller, service] = await Promise.all([
    readFile(controllerUrl, "utf8"),
    readFile(serviceUrl, "utf8"),
  ]);
  assert.match(
    controller,
    /@Post\("stock-reservations\/expire-due"\)\s+@RequireSelfPermissions\(MERCHANT_PERMISSIONS\.inventoryManage\)\s+expireDueStock\([\s\S]*?return this\.stock\.expireDue\(input, key, request\.authentication\.userId\)/,
  );
  const expiry = service.split("async expireDue(")[1]?.split(/\n  (?:private )?async /)[0];
  assert.ok(expiry);
  assert.match(expiry, /const merchant = await this\.requireMerchant\(userId\)/);
  assert.match(
    expiry,
    /inventoryReservation\.findMany\(\{\s+where: \{\s+merchantProfileId: merchant\.id/,
  );
  assert.match(
    expiry,
    /inventoryReservation\.updateMany\(\{\s+where: \{\s+id: reservation\.id,\s+merchantProfileId: merchant\.id/,
  );
  assert.match(
    expiry,
    /inventoryBalance\.findFirst\(\{\s+where: \{ id: line\.inventoryBalanceId, merchantProfileId: merchant\.id \}/,
  );
  assert.match(
    expiry,
    /inventoryBalance\.updateMany\(\{\s+where: \{\s+id: balance\.id,\s+merchantProfileId: merchant\.id/,
  );
  assert.match(
    expiry,
    /inventoryReservationExpiryRun\.findFirst\(\{\s+where: \{ merchantProfileId: merchant\.id, idempotencyKeyHash: keyHash \}/,
  );
});

void test("order cancellation reuses the atomic reservation release path", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /async releaseForOrderTransition\(/);
  assert.match(source, /private async releaseReservation\(/);
  assert.match(source, /transitionKeyHash}:stock-release/);
  assert.equal(source.match(/private async releaseReservation\(/g)?.length, 1);
});

void test("order fulfillment reuses the atomic reservation consumption path", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /async consumeForOrderTransition\(/);
  assert.match(source, /private async consumeReservation\(/);
  assert.match(source, /transitionKeyHash}:stock-consume/);
  assert.match(source, /Expired stock reservation must be released before fulfillment/);
  assert.equal(source.match(/private async consumeReservation\(/g)?.length, 1);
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

void test("reservation responses never expose internal idempotency fingerprints", async () => {
  const source = await readFile(serviceUrl, "utf8");
  for (const field of [
    "idempotencyKeyHash",
    "requestHash",
    "releaseKeyHash",
    "releaseRequestHash",
    "consumeKeyHash",
    "consumeRequestHash",
  ])
    assert.match(source, new RegExp(`"${field}"`));
  assert.match(source, /\.filter\(/);
});
