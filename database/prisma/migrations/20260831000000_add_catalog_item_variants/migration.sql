CREATE TABLE "catalog_item_variants" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "catalog_item_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "attributes" JSONB NOT NULL,
  "sku" VARCHAR(100),
  "barcode" VARCHAR(100),
  "price_amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "status" "CatalogItemStatus" NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "catalog_item_variants_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "catalog_item_variants_public_reference_key" ON "catalog_item_variants"("public_reference");
CREATE UNIQUE INDEX "catalog_item_variants_merchant_profile_id_sku_key" ON "catalog_item_variants"("merchant_profile_id", "sku");
CREATE UNIQUE INDEX "catalog_item_variants_merchant_profile_id_barcode_key" ON "catalog_item_variants"("merchant_profile_id", "barcode");
CREATE INDEX "catalog_item_variants_merchant_profile_id_catalog_item_id_s_idx" ON "catalog_item_variants"("merchant_profile_id", "catalog_item_id", "status", "updated_at");
ALTER TABLE "catalog_item_variants" ADD CONSTRAINT "catalog_item_variants_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog_item_variants" ADD CONSTRAINT "catalog_item_variants_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
