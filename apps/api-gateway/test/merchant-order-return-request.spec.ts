import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrl = new URL("../../../database/prisma/schema.prisma", import.meta.url);
const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260903020000_add_merchant_order_returns/migration.sql",
  import.meta.url,
);
const serviceUrl = new URL("../src/merchant/merchant-order-return.service.ts", import.meta.url);
const controllerUrl = new URL(
  "../src/merchant/merchant-order-return.controller.ts",
  import.meta.url,
);

void test("return requests and their lines are explicit tenant-scoped records", async () => {
  const schema = await readFile(schemaUrl, "utf8");
  const migration = await readFile(migrationUrl, "utf8");
  assert.match(schema, /model MerchantOrderReturn \{/);
  assert.match(schema, /model MerchantOrderReturnLine \{/);
  assert.match(schema, /refundReference\s+String\?/);
  assert.match(migration, /merchant_order_returns_merchant_id_idempotency_key/);
  assert.match(migration, /requested_quantity.*received_quantity/s);
  assert.match(migration, /received_quantity" <= "requested_quantity/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("return creation is idempotent, bounded by ordered quantities and auditable", async () => {
  const source = await readFile(serviceUrl, "utf8");
  assert.match(source, /merchant\.id}:order-return:/);
  assert.match(source, /status: \{ notIn: \["REJECTED", "CANCELLED"\] \}/);
  assert.match(source, /alreadyRequested \+ quantity > orderLine\.quantity/);
  assert.match(source, /Return quantity exceeds the remaining ordered quantity/);
  assert.match(source, /isolationLevel: "Serializable"/);
  assert.match(source, /merchant\.order\.return\.create/);
  assert.match(source, /status: "RETURN_REQUESTED"/);
});

void test("return API requires merchant permissions and never owns reimbursement", async () => {
  const service = await readFile(serviceUrl, "utf8");
  const controller = await readFile(controllerUrl, "utf8");
  assert.match(controller, /@Controller\("v1\/merchant\/returns"\)/);
  assert.match(controller, /MERCHANT_PERMISSIONS\.orderManage/);
  assert.match(controller, /MERCHANT_PERMISSIONS\.orderRead/);
  assert.match(controller, /@Headers\("idempotency-key"\)/);
  assert.doesNotMatch(service, /(?:database|prisma)\.(?:payment|ledgerEntry)/);
  assert.doesNotMatch(service, /paymentStatus:\s*"(?:PARTIALLY_REFUNDED|REFUNDED)"/);
});

void test("merchant return queue is bounded, tenant scoped and fingerprint free", async () => {
  const service = await readFile(serviceUrl, "utf8");
  const controller = await readFile(controllerUrl, "utf8");
  assert.match(service, /merchantOrderReturn\.findMany/);
  assert.match(service, /where: \{ merchantProfileId: merchant\.id \}/);
  assert.match(service, /take: 100/);
  assert.match(service, /requests\.map\(\(request\) => this\.serialize\(request\)\)/);
  assert.match(controller, /@Get\(\)[\s\S]*this\.returns\.list/);
  assert.match(controller, /MERCHANT_PERMISSIONS\.orderRead/);
  assert.match(service, /"proofReferenceHash"/);
});
