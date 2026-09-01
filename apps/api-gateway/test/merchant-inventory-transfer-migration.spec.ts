import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("stock transfers preserve their workflow and terminal history", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260901000000_add_inventory_transfers/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(
    migration,
    /'DRAFT', 'REQUESTED', 'APPROVED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'/,
  );
  assert.match(migration, /CREATE TABLE "inventory_transfers"/);
  assert.match(migration, /CREATE TABLE "inventory_transfer_lines"/);
  assert.match(migration, /variance_quantity.*received_quantity.*requested_quantity/s);
  assert.match(migration, /received or cancelled inventory transfers are immutable/);
  assert.match(migration, /terminal inventory transfer lines are immutable/);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/);
});

void test("stock transfer mutations are tenant scoped, serializable, audited and movement backed", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant-inventory-transfer.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /merchantProfileId: merchant\.id/);
  assert.match(source, /isolationLevel: "Serializable"/);
  assert.match(source, /status !== "REQUESTED"/);
  assert.match(source, /status !== "IN_TRANSIT"/);
  assert.match(source, /availableQuantity: \{ decrement: line\.requestedQuantity \}/);
  assert.match(source, /inTransferQuantity: \{ increment: line\.requestedQuantity \}/);
  assert.match(source, /inTransferQuantity: \{ decrement: line\.requestedQuantity \}/);
  assert.match(source, /availableQuantity: \{ increment: received \}/);
  assert.match(source, /Received quantity cannot exceed transferred quantity/);
  assert.match(source, /proofReference: input\.proofReference\.trim\(\)/);
  assert.match(source, /type: "TRANSFER"/);
  assert.match(source, /merchant\.inventory\.transfer\.approve/);
  assert.match(source, /merchant\.inventory\.transfer\.receive/);
});

void test("stock transfer endpoints require inventory permissions", async () => {
  const source = await readFile(
    new URL("../src/merchant/merchant-inventory-transfer.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /@Controller\("v1\/merchant\/inventory\/transfers"\)/);
  assert.match(source, /inventoryRead/);
  assert.equal(source.match(/inventoryManage/g)?.length, 6);
});
