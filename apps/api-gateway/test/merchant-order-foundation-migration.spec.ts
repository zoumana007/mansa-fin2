import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("merchant order foundation preserves every canonical order family and status", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260902000000_add_merchant_order_foundation/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  for (const type of [
    "COUNTER",
    "ON_SITE",
    "ONLINE",
    "PHONE",
    "HUB",
    "DELIVERY",
    "TAKEAWAY",
    "SUPPLIER",
    "RESERVATION",
    "INSTITUTIONAL",
  ])
    assert.match(migration, new RegExp(`'${type}'`));
  for (const status of [
    "DRAFT",
    "CREATED",
    "CONFIRMED",
    "PREPARING",
    "READY",
    "IN_DELIVERY",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "COMPLETED",
    "CANCELLED",
    "REFUNDED",
    "DISPUTED",
  ])
    assert.match(migration, new RegExp(`'${status}'`));
  assert.match(migration, /CREATE TABLE "merchant_orders"/);
  assert.match(migration, /CREATE TABLE "merchant_order_lines"/);
  assert.match(migration, /line_total_amount.*quantity.*unit_price_amount/s);
  assert.match(migration, /merchant order line snapshots are immutable outside draft status/);
  assert.match(
    migration,
    /total_amount.*subtotal_amount.*discount_amount.*tax_amount.*tip_amount/s,
  );
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("merchant order creation is server-priced, tenant scoped, idempotent and non-financial", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant-order.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /merchantProfileId: merchant\.id/);
  assert.match(source, /Idempotency-Key header is required/);
  assert.match(source, /item\.priceAmount/);
  assert.match(source, /variant\.priceAmount/);
  assert.match(source, /quantity \* unitPriceAmount/);
  assert.match(source, /currencyCode: merchant\.currencyCode/);
  assert.match(source, /merchant\.order\.create/);
  assert.doesNotMatch(source, /ledger|inventoryMovement|(?:database|prisma)\.payment/i);
});

void test("merchant order endpoints are self-service permission guarded", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant-order.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /@Controller\("v1\/merchant\/orders"\)/);
  assert.equal(source.match(/MERCHANT_PERMISSIONS\.orderRead/g)?.length, 2);
  assert.equal(source.match(/MERCHANT_PERMISSIONS\.orderCreate/g)?.length, 1);
});
