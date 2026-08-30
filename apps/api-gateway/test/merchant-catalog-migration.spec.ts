import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("catalog foundation is tenant scoped, auditable and non-financial", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260830050000_add_catalog_foundation/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /"merchant_profile_id" UUID NOT NULL/);
  assert.match(migration, /"price_amount" BIGINT NOT NULL/);
  assert.match(migration, /UNIQUE INDEX "catalog_items_merchant_profile_id_sku_key"/);
  assert.match(migration, /merchant\.catalog\.read/);
  assert.match(migration, /merchant\.catalog\.create/);

  const source = await readFile(
    new URL("../src/merchant/merchant-catalog.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /where: \{ merchantProfileId: merchant\.id \}/);
  assert.match(source, /take: 100/);
  assert.match(source, /merchant\.catalog\.item\.create/);
  assert.match(source, /priceAmount: item\.priceAmount\.toString\(\)/);
  assert.doesNotMatch(source, /ledger|paymentStatus|PAID/);
});

void test("catalog updates are owner scoped, versioned and auditable", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260830060000_add_catalog_update_permission/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /merchant\.catalog\.update/);
  assert.match(migration, /true/);

  const source = await readFile(
    new URL("../src/merchant/merchant-catalog.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /id: itemId, merchantProfileId: merchant\.id, version: expectedVersion/);
  assert.match(source, /version: \{ increment: 1 \}/);
  assert.match(source, /merchant\.catalog\.item\.update/);
  assert.match(source, /current\.status === "ARCHIVED"/);
  assert.match(source, /if \(current === "ACTIVE"\) return next === "ARCHIVED"/);
  assert.match(source, /return false/);
});

void test("catalog categories are hierarchical, tenant scoped and logically archived", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260830070000_add_catalog_categories/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE "catalog_categories"/);
  assert.match(migration, /"parent_id" UUID/);
  assert.match(migration, /FOREIGN KEY \("parent_id"\)/);
  assert.match(migration, /ADD COLUMN "category_id" UUID/);
  const source = await readFile(
    new URL("../src/merchant/merchant-catalog.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /merchantProfileId: merchant\.id, status: "ACTIVE"/);
  assert.match(source, /merchant\.catalog\.category\.archive/);
  assert.match(source, /version: \{ increment: 1 \}/);
});

void test("catalog variants own commercial attributes without owning stock", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260831000000_add_catalog_item_variants/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE "catalog_item_variants"/);
  assert.match(migration, /"attributes" JSONB NOT NULL/);
  assert.match(migration, /"price_amount" BIGINT NOT NULL/);
  assert.match(migration, /merchant_profile_id_catalog_item_id/);
  assert.doesNotMatch(migration, /stock|quantity|inventory/);
  const source = await readFile(
    new URL("../src/merchant/merchant-catalog.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /merchant\.catalog\.variant\.create/);
  assert.match(source, /merchant\.catalog\.variant\.update/);
  assert.match(source, /version: \{ increment: 1 \}/);
});

void test("catalog options are generic, bounded and stock independent", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260831010000_add_catalog_item_options/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /CatalogOptionInputType/);
  assert.match(migration, /additional_price_amount/);
  assert.match(migration, /additional_duration_minutes/);
  assert.doesNotMatch(migration, /stock|inventory|quantity/);
  const source = await readFile(
    new URL("../src/merchant/merchant-catalog.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /merchant\.catalog\.option\.create/);
  assert.match(source, /Select options require 1 to 50 unique bounded values/);
  assert.match(source, /merchantProfileId: merchant\.id/);
});
