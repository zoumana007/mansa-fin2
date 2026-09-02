import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrl = new URL("../../../database/prisma/schema.prisma", import.meta.url);
const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260902010000_align_merchant_orders_with_canonical_commerce/migration.sql",
  import.meta.url,
);
const serviceUrl = new URL("../src/merchant/merchant-order.service.ts", import.meta.url);

void test("orders keep lifecycle, payment and fulfillment states separate", async () => {
  const schema = await readFile(schemaUrl, "utf8");
  for (const model of [
    "MerchantOrderChannel",
    "MerchantOrderFulfillmentMode",
    "MerchantOrderPaymentStatus",
    "MerchantOrderFulfillmentStatus",
  ])
    assert.match(schema, new RegExp(`enum ${model}`));
  assert.match(schema, /paymentStatus\s+MerchantOrderPaymentStatus/);
  assert.match(schema, /fulfillmentStatus\s+MerchantOrderFulfillmentStatus/);
  assert.match(schema, /organizationId\s+String/);
  assert.match(schema, /environment\s+String/);
});

void test("canonical alignment backfills legacy orders without rewriting their migration", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /UPDATE "merchant_orders" AS orders/);
  assert.match(migration, /JOIN "pay_organizations"/);
  assert.match(migration, /requires an organization for every existing merchant order/);
  assert.match(migration, /Legacy compatibility classification/);
  assert.match(migration, /Payment remains financially authoritative/);
  assert.match(migration, /Fulfillment remains logistically authoritative/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("merchant order creation derives legacy type and cannot set financial state", async () => {
  const service = await readFile(serviceUrl, "utf8");
  assert.match(service, /channel: input\.channel/);
  assert.match(service, /fulfillmentMode: input\.fulfillmentMode/);
  assert.match(service, /type: this\.legacyType/);
  assert.match(service, /organizationId: merchant\.organization\.id/);
  assert.match(service, /environment: merchant\.environment/);
  assert.doesNotMatch(service, /input\.(paymentStatus|fulfillmentStatus|status)/);
  assert.doesNotMatch(service, /ledger|inventoryMovement/i);
});
