import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260903000000_add_order_line_preparation/migration.sql",
  import.meta.url,
);
const serviceUrl = new URL("../src/merchant/merchant-order.service.ts", import.meta.url);
const controllerUrl = new URL("../src/merchant/merchant-order.controller.ts", import.meta.url);

void test("order line preparation evidence is versioned, scoped and append-only", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /merchant_order_lines.*"version" INTEGER NOT NULL DEFAULT 1/s);
  assert.match(migration, /CREATE TABLE "merchant_order_line_commands"/);
  assert.match(migration, /order_line_id.*idempotency_key_hash/s);
  assert.match(migration, /merchant order line command evidence is append-only/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("line preparation is tenant scoped, idempotent and optimistic", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /PENDING: \["IN_PREPARATION"\]/);
  assert.match(source, /IN_PREPARATION: \["READY"\]/);
  assert.match(source, /orderLineId: lineId, merchantProfileId: merchant\.id/);
  assert.match(source, /preparationStatus: current\.preparationStatus/);
  assert.match(source, /version: input\.expectedVersion/);
  assert.match(source, /merchant\.order\.line\.preparation\.transition/);
  assert.match(source, /isolationLevel: "Serializable"/);
  assert.doesNotMatch(source, /paymentStatus:\s*"PAID"/);
});

void test("an order cannot become ready before every line is ready", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /input\.targetStatus === "READY"/);
  assert.match(source, /line\.preparationStatus === "READY"/);
  assert.match(source, /Every active order line must be ready/);
});

void test("line preparation uses the existing order management authority", async () => {
  const source = await readFile(controllerUrl, "utf8");
  assert.match(source, /:id\/lines\/:lineId\/preparation-transitions/);
  assert.match(source, /transitionLine\(/);
  assert.match(source, /MERCHANT_PERMISSIONS\.orderManage/);
  assert.match(source, /@Headers\("idempotency-key"\)/);
});
