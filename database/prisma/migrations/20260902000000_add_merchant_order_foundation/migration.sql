CREATE TYPE "MerchantOrderType" AS ENUM ('COUNTER', 'ON_SITE', 'ONLINE', 'PHONE', 'HUB', 'DELIVERY', 'TAKEAWAY', 'SUPPLIER', 'RESERVATION', 'INSTITUTIONAL');
CREATE TYPE "MerchantOrderStatus" AS ENUM ('DRAFT', 'CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'IN_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'DISPUTED');

CREATE TABLE "merchant_orders" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "location_id" UUID,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "type" "MerchantOrderType" NOT NULL,
  "status" "MerchantOrderStatus" NOT NULL DEFAULT 'DRAFT',
  "currency_code" CHAR(3) NOT NULL,
  "subtotal_amount" BIGINT NOT NULL,
  "discount_amount" BIGINT NOT NULL DEFAULT 0,
  "tax_amount" BIGINT NOT NULL DEFAULT 0,
  "tip_amount" BIGINT NOT NULL DEFAULT 0,
  "total_amount" BIGINT NOT NULL,
  "note" VARCHAR(500),
  "created_by_user_id" UUID NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "confirmed_at" TIMESTAMPTZ(6),
  "completed_at" TIMESTAMPTZ(6),
  "cancelled_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "merchant_orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "merchant_order_lines" (
  "id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "catalog_item_id" UUID NOT NULL,
  "catalog_variant_id" UUID,
  "line_key" VARCHAR(80) NOT NULL,
  "name_snapshot" VARCHAR(200) NOT NULL,
  "quantity" BIGINT NOT NULL,
  "unit_price_amount" BIGINT NOT NULL,
  "line_total_amount" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_order_lines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "merchant_orders_public_reference_key" ON "merchant_orders"("public_reference");
CREATE UNIQUE INDEX "merchant_orders_merchant_profile_id_idempotency_key_hash_key" ON "merchant_orders"("merchant_profile_id", "idempotency_key_hash");
CREATE INDEX "merchant_orders_merchant_profile_id_status_created_at_idx" ON "merchant_orders"("merchant_profile_id", "status", "created_at");
CREATE INDEX "merchant_orders_location_id_status_created_at_idx" ON "merchant_orders"("location_id", "status", "created_at");
CREATE UNIQUE INDEX "merchant_order_lines_order_id_line_key_key" ON "merchant_order_lines"("order_id", "line_key");
CREATE INDEX "merchant_order_lines_merchant_profile_id_order_id_idx" ON "merchant_order_lines"("merchant_profile_id", "order_id");
CREATE INDEX "merchant_order_lines_catalog_item_id_catalog_variant_id_idx" ON "merchant_order_lines"("catalog_item_id", "catalog_variant_id");

ALTER TABLE "merchant_orders" ADD CONSTRAINT "merchant_orders_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_orders" ADD CONSTRAINT "merchant_orders_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_lines" ADD CONSTRAINT "merchant_order_lines_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_lines" ADD CONSTRAINT "merchant_order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "merchant_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_lines" ADD CONSTRAINT "merchant_order_lines_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_lines" ADD CONSTRAINT "merchant_order_lines_catalog_variant_id_fkey" FOREIGN KEY ("catalog_variant_id") REFERENCES "catalog_item_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000976', 'merchant.order.read', 'Consulter les commandes de son commerce', false),
  ('00000000-0000-4000-8000-000000000977', 'merchant.order.create', 'Créer une commande brouillon pour son commerce', true);

-- PrismaUnsupportedStart
ALTER TABLE "merchant_orders" ADD CONSTRAINT "merchant_orders_amounts_check" CHECK ("subtotal_amount" >= 0 AND "discount_amount" >= 0 AND "discount_amount" <= "subtotal_amount" AND "tax_amount" >= 0 AND "tip_amount" >= 0 AND "total_amount" = "subtotal_amount" - "discount_amount" + "tax_amount" + "tip_amount");
ALTER TABLE "merchant_orders" ADD CONSTRAINT "merchant_orders_version_check" CHECK ("version" > 0);
ALTER TABLE "merchant_order_lines" ADD CONSTRAINT "merchant_order_lines_amounts_check" CHECK ("quantity" > 0 AND "unit_price_amount" >= 0 AND "line_total_amount" = "quantity" * "unit_price_amount");

CREATE FUNCTION prevent_merchant_order_line_mutation() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "merchant_orders" WHERE "id" = CASE WHEN TG_OP = 'DELETE' THEN OLD."order_id" ELSE NEW."order_id" END AND "status" <> 'DRAFT') THEN
    RAISE EXCEPTION 'merchant order line snapshots are immutable outside draft status';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "merchant_order_lines_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "merchant_order_lines" FOR EACH ROW EXECUTE FUNCTION prevent_merchant_order_line_mutation();
-- PrismaUnsupportedEnd
