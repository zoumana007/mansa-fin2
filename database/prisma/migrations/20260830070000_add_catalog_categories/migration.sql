CREATE TABLE "catalog_categories" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "parent_id" UUID,
  "name" VARCHAR(120) NOT NULL,
  "key" VARCHAR(120) NOT NULL,
  "status" "CatalogItemStatus" NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "catalog_categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "catalog_categories_public_reference_key" ON "catalog_categories"("public_reference");
CREATE UNIQUE INDEX "catalog_categories_merchant_profile_id_key_key" ON "catalog_categories"("merchant_profile_id", "key");
CREATE INDEX "catalog_categories_merchant_profile_id_parent_id_status_nam_idx" ON "catalog_categories"("merchant_profile_id", "parent_id", "status", "name");
ALTER TABLE "catalog_categories" ADD CONSTRAINT "catalog_categories_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog_categories" ADD CONSTRAINT "catalog_categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "catalog_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "catalog_items" ADD COLUMN "category_id" UUID;
CREATE INDEX "catalog_items_merchant_profile_id_category_id_status_idx" ON "catalog_items"("merchant_profile_id", "category_id", "status");
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "catalog_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
