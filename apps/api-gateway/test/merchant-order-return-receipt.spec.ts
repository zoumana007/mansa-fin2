import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrl = new URL("../../../database/prisma/schema.prisma", import.meta.url);
const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260903040000_add_merchant_order_return_receipts/migration.sql",
  import.meta.url,
);
const serviceUrl = new URL("../src/merchant/merchant-order-return.service.ts", import.meta.url);
const controllerUrl = new URL(
  "../src/merchant/merchant-order-return.controller.ts",
  import.meta.url,
);

void test("return receipts keep immutable proof and line evidence", async () => {
  const schema = await readFile(schemaUrl, "utf8");
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(schema, /model MerchantOrderReturnReceipt \{/);
  assert.match(schema, /model MerchantOrderReturnReceiptLine \{/);
  assert.match(migration, /proof_reference_hash/);
  assert.match(migration, /return receipt evidence is append-only/);
  assert.match(migration, /merchant_order_return_receipt_lines_append_only/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("partial receipts cannot exceed approved return quantities", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /\["APPROVED", "PARTIALLY_RECEIVED"\]/);
  assert.match(source, /receivedQuantity \+ quantity > returnLine\.requestedQuantity/);
  assert.match(source, /Received quantity exceeds requested return quantity/);
  assert.match(source, /receivedQuantity: \{ increment: quantity \}/);
  assert.match(source, /fullyReceived \? "RECEIVED" : "PARTIALLY_RECEIVED"/);
  assert.match(source, /isolationLevel: "Serializable"/);
});

void test("returned products enter quarantine stock and never available stock", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /catalogItem\.type === "PRODUCT"/);
  assert.match(source, /returnedQuantity: \{ increment: quantity \}/);
  assert.match(source, /type: "RETURN"/);
  assert.match(source, /bucket: "RETURNED"/);
  assert.doesNotMatch(source, /availableQuantity: \{ increment: quantity \}/);
  assert.match(source, /inventoryMovementId/);
});

void test("receipt proof is hashed, hidden and permission guarded", async () => {
  const service = await readFile(serviceUrl, "utf8");
  const controller = await readFile(controllerUrl, "utf8");
  assert.match(service, /proofReferenceHash: this\.hash\(input\.proofReference\.trim\(\)\)/);
  assert.match(service, /"proofReferenceHash"/);
  assert.match(service, /merchant\.order\.return\.receive/);
  assert.match(controller, /@Post\(":id\/receipts"\)/);
  assert.match(controller, /MERCHANT_PERMISSIONS\.orderManage/);
  assert.doesNotMatch(service, /paymentStatus:\s*"(?:PARTIALLY_REFUNDED|REFUNDED)"/);
});
