CREATE TYPE "CatalogOptionKind" AS ENUM ('OPTION', 'SUPPLEMENT');
CREATE TYPE "CatalogOptionInputType" AS ENUM ('BOOLEAN', 'SINGLE_SELECT', 'MULTI_SELECT', 'TEXT', 'NUMBER');
CREATE TABLE "catalog_item_options" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL, "catalog_item_id" UUID NOT NULL,
  "kind" "CatalogOptionKind" NOT NULL, "input_type" "CatalogOptionInputType" NOT NULL,
  "key" VARCHAR(80) NOT NULL, "label" VARCHAR(160) NOT NULL, "help_text" VARCHAR(500),
  "required" BOOLEAN NOT NULL DEFAULT false, "values" JSONB, "default_value" VARCHAR(200),
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "additional_price_amount" BIGINT NOT NULL DEFAULT 0,
  "additional_duration_minutes" INTEGER NOT NULL DEFAULT 0,
  "status" "CatalogItemStatus" NOT NULL DEFAULT 'DRAFT', "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "catalog_item_options_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "catalog_item_options_public_reference_key" ON "catalog_item_options"("public_reference");
CREATE UNIQUE INDEX "catalog_item_options_merchant_profile_id_catalog_item_id_ke_key" ON "catalog_item_options"("merchant_profile_id", "catalog_item_id", "key");
CREATE INDEX "catalog_item_options_merchant_profile_id_catalog_item_id_st_idx" ON "catalog_item_options"("merchant_profile_id", "catalog_item_id", "status", "display_order");
ALTER TABLE "catalog_item_options" ADD CONSTRAINT "catalog_item_options_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog_item_options" ADD CONSTRAINT "catalog_item_options_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
