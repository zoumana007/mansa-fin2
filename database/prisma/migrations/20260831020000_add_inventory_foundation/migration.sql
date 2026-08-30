CREATE TYPE "InventoryLocationType" AS ENUM ('STORE', 'WAREHOUSE', 'REGISTER', 'VEHICLE', 'DEPOT', 'ZONE', 'SHELF');
CREATE TYPE "InventoryBucket" AS ENUM ('AVAILABLE', 'RESERVED', 'ON_ORDER', 'DAMAGED', 'RETURNED', 'IN_TRANSFER');
CREATE TYPE "InventoryMovementType" AS ENUM ('ENTRY', 'SALE', 'RETURN', 'TRANSFER', 'CORRECTION', 'LOSS', 'THEFT', 'BREAKAGE', 'EXPIRATION', 'PRODUCTION', 'SUPPLIER_RECEIPT', 'INVENTORY');

CREATE TABLE "inventory_locations" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "type" "InventoryLocationType" NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "code" VARCHAR(80) NOT NULL,
  "status" "CatalogItemStatus" NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "inventory_locations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "inventory_balances" (
  "id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "location_id" UUID NOT NULL,
  "catalog_item_id" UUID NOT NULL,
  "catalog_variant_id" UUID,
  "stock_key" VARCHAR(80) NOT NULL,
  "available_quantity" BIGINT NOT NULL DEFAULT 0,
  "reserved_quantity" BIGINT NOT NULL DEFAULT 0,
  "on_order_quantity" BIGINT NOT NULL DEFAULT 0,
  "damaged_quantity" BIGINT NOT NULL DEFAULT 0,
  "returned_quantity" BIGINT NOT NULL DEFAULT 0,
  "in_transfer_quantity" BIGINT NOT NULL DEFAULT 0,
  "minimum_quantity" BIGINT,
  "maximum_quantity" BIGINT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "inventory_balances_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "inventory_movements" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "inventory_balance_id" UUID NOT NULL,
  "location_id" UUID NOT NULL,
  "catalog_item_id" UUID NOT NULL,
  "catalog_variant_id" UUID,
  "type" "InventoryMovementType" NOT NULL,
  "bucket" "InventoryBucket" NOT NULL,
  "quantity_delta" BIGINT NOT NULL,
  "quantity_after" BIGINT NOT NULL,
  "reason" VARCHAR(500),
  "lot_reference" VARCHAR(120),
  "expires_at" TIMESTAMPTZ(6),
  "actor_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id")
);

-- PrismaUnsupportedStart
ALTER TABLE "inventory_balances" ADD CONSTRAINT "inventory_balances_nonnegative" CHECK (
  "available_quantity" >= 0 AND "reserved_quantity" >= 0 AND
  "on_order_quantity" >= 0 AND "damaged_quantity" >= 0 AND
  "returned_quantity" >= 0 AND "in_transfer_quantity" >= 0
);
ALTER TABLE "inventory_balances" ADD CONSTRAINT "inventory_balances_thresholds" CHECK (
  ("minimum_quantity" IS NULL OR "minimum_quantity" >= 0) AND
  ("maximum_quantity" IS NULL OR "maximum_quantity" >= 0) AND
  ("minimum_quantity" IS NULL OR "maximum_quantity" IS NULL OR "minimum_quantity" <= "maximum_quantity")
);
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_nonzero" CHECK ("quantity_delta" <> 0);
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_after_nonnegative" CHECK ("quantity_after" >= 0);
-- PrismaUnsupportedEnd

CREATE UNIQUE INDEX "inventory_locations_public_reference_key" ON "inventory_locations"("public_reference");
CREATE UNIQUE INDEX "inventory_locations_merchant_profile_id_code_key" ON "inventory_locations"("merchant_profile_id", "code");
CREATE INDEX "inventory_locations_merchant_profile_id_status_name_idx" ON "inventory_locations"("merchant_profile_id", "status", "name");
CREATE UNIQUE INDEX "inventory_balances_merchant_profile_id_location_id_stock_ke_key" ON "inventory_balances"("merchant_profile_id", "location_id", "stock_key");
CREATE INDEX "inventory_balances_merchant_profile_id_catalog_item_id_cata_idx" ON "inventory_balances"("merchant_profile_id", "catalog_item_id", "catalog_variant_id");
CREATE UNIQUE INDEX "inventory_movements_public_reference_key" ON "inventory_movements"("public_reference");
CREATE UNIQUE INDEX "inventory_movements_merchant_profile_id_idempotency_key_has_key" ON "inventory_movements"("merchant_profile_id", "idempotency_key_hash");
CREATE INDEX "inventory_movements_merchant_profile_id_created_at_id_idx" ON "inventory_movements"("merchant_profile_id", "created_at", "id");
CREATE INDEX "inventory_movements_inventory_balance_id_created_at_id_idx" ON "inventory_movements"("inventory_balance_id", "created_at", "id");

ALTER TABLE "inventory_locations" ADD CONSTRAINT "inventory_locations_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_balances" ADD CONSTRAINT "inventory_balances_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_balances" ADD CONSTRAINT "inventory_balances_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_balances" ADD CONSTRAINT "inventory_balances_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_balances" ADD CONSTRAINT "inventory_balances_catalog_variant_id_fkey" FOREIGN KEY ("catalog_variant_id") REFERENCES "catalog_item_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_inventory_balance_id_fkey" FOREIGN KEY ("inventory_balance_id") REFERENCES "inventory_balances"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_catalog_variant_id_fkey" FOREIGN KEY ("catalog_variant_id") REFERENCES "catalog_item_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000974', 'merchant.inventory.read', 'Consulter le stock de son commerce', false),
  ('00000000-0000-4000-8000-000000000975', 'merchant.inventory.manage', 'Créer des emplacements et enregistrer des mouvements de stock', true);
