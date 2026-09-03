import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260903010000_add_order_fulfillment_proofs/migration.sql",
  import.meta.url,
);
const serviceUrl = new URL("../src/merchant/merchant-order.service.ts", import.meta.url);
const controllerUrl = new URL("../src/merchant/merchant-order.controller.ts", import.meta.url);

void test("fulfillment proofs are immutable, tenant scoped and secret-minimized", async () => {
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(migration, /CREATE TABLE "merchant_order_fulfillment_proofs"/);
  assert.match(migration, /"evidence_reference_hash" CHAR\(64\) NOT NULL/);
  assert.match(migration, /merchant order fulfillment proof is immutable/);
  assert.match(migration, /order_id.*kind.*key/s);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("pickup and delivery completion fail closed without matching proof", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /targetStatus === "FULFILLED"/);
  assert.match(source, /kind === "PICKUP_HANDOFF"/);
  assert.match(source, /Pickup handoff proof is required/);
  assert.match(source, /targetStatus === "DELIVERED"/);
  assert.match(source, /kind === "DELIVERY_COMPLETION"/);
  assert.match(source, /Delivery completion proof is required/);
});

void test("proof creation hashes evidence and audits only safe metadata", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /evidenceReferenceHash: this\.hash\(input\.evidenceReference\.trim\(\)\)/);
  assert.match(source, /merchant\.order\.fulfillment\.proof\.create/);
  assert.match(source, /isolationLevel: "Serializable"/);
  assert.match(source, /"evidenceReferenceHash"/);
  assert.doesNotMatch(source, /newValue:\s*\{[^}]*evidenceReference[,:]/s);
});

void test("fulfillment proof endpoint reuses critical order authority and idempotency", async () => {
  const source = await readFile(controllerUrl, "utf8");
  assert.match(source, /@Post\(":id\/fulfillment-proofs"\)/);
  assert.match(source, /MERCHANT_PERMISSIONS\.orderManage/);
  assert.match(source, /createFulfillmentProof\(/);
  assert.match(source, /@Headers\("idempotency-key"\)/);
});
