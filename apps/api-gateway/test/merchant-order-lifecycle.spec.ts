import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260902020000_add_merchant_order_lifecycle/migration.sql",
  import.meta.url,
);
const serviceUrl = new URL("../src/merchant/merchant-order.service.ts", import.meta.url);
const controllerUrl = new URL("../src/merchant/merchant-order.controller.ts", import.meta.url);

void test("order transition evidence is idempotent, tenant scoped and append-only", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /CREATE TABLE "merchant_order_commands"/);
  assert.match(migration, /order_id.*idempotency_key_hash/s);
  assert.match(migration, /result_snapshot/);
  assert.match(migration, /merchant order command evidence is append-only/);
  assert.match(migration, /merchant\.order\.manage/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("order lifecycle is canonical, optimistic and financially isolated", async () => {
  const source = await readFile(serviceUrl, "utf8");
  for (const transition of [
    'DRAFT: ["PENDING_CONFIRMATION", "CANCELLED"]',
    'PENDING_CONFIRMATION: ["CONFIRMED", "CANCELLED", "EXPIRED"]',
    'CONFIRMED: ["ACCEPTED", "CANCELLED", "REJECTED"]',
    'ACCEPTED: ["IN_PREPARATION", "CANCELLED"]',
    'IN_PREPARATION: ["READY", "CANCELLED"]',
    'READY: ["FULFILLED", "IN_DELIVERY"]',
    'FULFILLED: ["COMPLETED"]',
    'IN_DELIVERY: ["DELIVERED"]',
    'DELIVERED: ["COMPLETED"]',
  ])
    assert.ok(source.includes(transition));
  assert.match(source, /version: input\.expectedVersion/);
  assert.match(source, /isolationLevel: "Serializable"/);
  assert.match(source, /merchant\.order\.transition/);
  assert.match(source, /previousStatus: current\.status/);
  assert.doesNotMatch(source, /resultSnapshot = this\.serialize/);
  assert.match(source, /paid order requires the financial cancellation workflow/);
  assert.doesNotMatch(source, /status:\s*"(?:PAID|FULFILLED|REFUNDED)"/);
  assert.doesNotMatch(source, /ledger|inventoryMovement|(?:database|prisma)\.payment/i);
});

void test("fulfillment follows the order mode and never infers payment state", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /requireFulfillmentRoute/);
  assert.match(source, /MERCHANT_DELIVERY.*PARTNER_DELIVERY.*CUSTOMER_CARRIER/s);
  assert.match(source, /delivery && targetStatus !== "IN_DELIVERY"/);
  assert.match(source, /!delivery && targetStatus !== "FULFILLED"/);
  assert.match(source, /FULFILLED: "PICKED_UP"/);
  assert.match(source, /IN_DELIVERY: "IN_TRANSIT"/);
  assert.match(source, /DELIVERED: "DELIVERED"/);
  assert.match(source, /targetStatus === "COMPLETED".*completedAt/s);
  assert.doesNotMatch(source, /paymentStatus:\s*"PAID"/);
});

void test("physical fulfillment consumes its stock reservation atomically", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /\["FULFILLED", "IN_DELIVERY"\]\.includes/);
  assert.match(source, /catalogItem\.type === "PRODUCT"/);
  assert.match(source, /Physical order requires an active stock reservation/);
  assert.match(source, /this\.stock\.consumeForOrderTransition\(/);
});

void test("order transitions require a dedicated critical permission and idempotency key", async () => {
  const source = await readFile(controllerUrl, "utf8");
  assert.match(source, /@Post\(":id\/transitions"\)/);
  assert.match(source, /MERCHANT_PERMISSIONS\.orderManage/);
  assert.match(source, /@Headers\("idempotency-key"\)/);
});

void test("order reads expose reservation state without internal request fingerprints", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /stockReservation:\s*\{/);
  assert.match(source, /publicReference: true, status: true, version: true, expiresAt: true/);
  assert.match(source, /"idempotencyKeyHash".*"requestHash".*"evidenceReferenceHash"/s);
});

void test("terminal order transitions release active stock in the same transaction", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /\["CANCELLED", "REJECTED", "EXPIRED"\]\.includes/);
  assert.match(source, /status: "ACTIVE"/);
  assert.match(source, /this\.stock\.releaseForOrderTransition\(/);
  assert.match(source, /`ORDER_\$\{input\.targetStatus\}/);
  assert.ok(
    source.indexOf("this.stock.releaseForOrderTransition(") <
      source.indexOf("merchantOrder.findUniqueOrThrow"),
  );
});
