import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrl = new URL("../../../database/prisma/schema.prisma", import.meta.url);
const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260903030000_add_merchant_order_return_decisions/migration.sql",
  import.meta.url,
);
const serviceUrl = new URL("../src/merchant/merchant-order-return.service.ts", import.meta.url);
const controllerUrl = new URL(
  "../src/merchant/merchant-order-return.controller.ts",
  import.meta.url,
);

void test("return decisions are versioned and append-only", async () => {
  const schema = await readFile(schemaUrl, "utf8");
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(schema, /model MerchantOrderReturnCommand \{/);
  assert.match(migration, /return_id.*idempotency_key_hash/s);
  assert.match(migration, /result_snapshot/);
  assert.match(migration, /return command evidence is append-only/);
  assert.match(migration, /CHECK \("return_version" > 1\)/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("only a pending request can be approved, rejected or cancelled", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /current\.status !== "REQUESTED"/);
  assert.match(source, /version: input\.expectedVersion/);
  assert.match(source, /status: input\.targetStatus/);
  assert.match(source, /decidedByUserId: userId/);
  assert.match(source, /merchant\.order\.return\.decision/);
  assert.match(source, /isolationLevel: "Serializable"/);
});

void test("rejecting the last active request restores the completed aggregate order", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /otherActiveReturns === 0/);
  assert.match(source, /current\.order\.status === "RETURN_REQUESTED"/);
  assert.match(source, /status: "COMPLETED"/);
  assert.match(source, /fulfilledStatus|restoredFulfillmentStatus/);
  assert.match(source, /merchantOrderCommand\.create/);
  assert.doesNotMatch(source, /paymentStatus:\s*"(?:PARTIALLY_REFUNDED|REFUNDED)"/);
});

void test("return decisions require critical merchant order authority and idempotency", async () => {
  const source = await readFile(controllerUrl, "utf8");
  assert.match(source, /@Post\(":id\/decisions"\)/);
  assert.match(source, /MERCHANT_PERMISSIONS\.orderManage/);
  assert.match(source, /@Headers\("idempotency-key"\)/);
});
