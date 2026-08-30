CREATE TYPE "CatalogItemType" AS ENUM ('PRODUCT', 'SERVICE', 'PACKAGE', 'FEE', 'OTHER');
CREATE TYPE "CatalogItemStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

CREATE TABLE "catalog_items" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "type" "CatalogItemType" NOT NULL,
  "status" "CatalogItemStatus" NOT NULL DEFAULT 'DRAFT',
  "name" VARCHAR(200) NOT NULL,
  "description" VARCHAR(2000),
  "sku" VARCHAR(100),
  "barcode" VARCHAR(100),
  "price_amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "unit" VARCHAR(50) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "catalog_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "catalog_items_public_reference_key" ON "catalog_items"("public_reference");
CREATE UNIQUE INDEX "catalog_items_merchant_profile_id_sku_key" ON "catalog_items"("merchant_profile_id", "sku");
CREATE UNIQUE INDEX "catalog_items_merchant_profile_id_barcode_key" ON "catalog_items"("merchant_profile_id", "barcode");
CREATE INDEX "catalog_items_merchant_profile_id_status_updated_at_idx" ON "catalog_items"("merchant_profile_id", "status", "updated_at");
CREATE INDEX "catalog_items_merchant_profile_id_type_status_idx" ON "catalog_items"("merchant_profile_id", "type", "status");
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "sensitive") VALUES
  ('00000000-0000-4000-8000-000000000971', 'merchant.catalog.read', 'Consulter le catalogue de son commerce', false),
  ('00000000-0000-4000-8000-000000000972', 'merchant.catalog.create', 'Créer un élément dans le catalogue de son commerce', true);
