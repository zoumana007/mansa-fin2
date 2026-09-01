CREATE TYPE "InventoryTransferStatus" AS ENUM ('DRAFT', 'REQUESTED', 'APPROVED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED');

CREATE TABLE "inventory_transfers" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "source_location_id" UUID NOT NULL,
  "destination_location_id" UUID NOT NULL,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "status" "InventoryTransferStatus" NOT NULL DEFAULT 'DRAFT',
  "reason" VARCHAR(500) NOT NULL,
  "proof_reference" VARCHAR(200),
  "discrepancy_reason" VARCHAR(500),
  "created_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "dispatched_by_user_id" UUID,
  "received_by_user_id" UUID,
  "version" INTEGER NOT NULL DEFAULT 1,
  "requested_at" TIMESTAMPTZ(6),
  "approved_at" TIMESTAMPTZ(6),
  "dispatched_at" TIMESTAMPTZ(6),
  "received_at" TIMESTAMPTZ(6),
  "cancelled_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "inventory_transfers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "inventory_transfer_lines" (
  "id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "transfer_id" UUID NOT NULL,
  "catalog_item_id" UUID NOT NULL,
  "catalog_variant_id" UUID,
  "stock_key" VARCHAR(80) NOT NULL,
  "requested_quantity" BIGINT NOT NULL,
  "received_quantity" BIGINT,
  "variance_quantity" BIGINT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "inventory_transfer_lines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "inventory_transfers_public_reference_key" ON "inventory_transfers"("public_reference");
CREATE UNIQUE INDEX "inventory_transfers_merchant_profile_id_idempotency_key_has_key" ON "inventory_transfers"("merchant_profile_id", "idempotency_key_hash");
CREATE INDEX "inventory_transfers_merchant_profile_id_status_created_at_idx" ON "inventory_transfers"("merchant_profile_id", "status", "created_at");
CREATE INDEX "inventory_transfers_source_location_id_status_idx" ON "inventory_transfers"("source_location_id", "status");
CREATE INDEX "inventory_transfers_destination_location_id_status_idx" ON "inventory_transfers"("destination_location_id", "status");
CREATE UNIQUE INDEX "inventory_transfer_lines_transfer_id_stock_key_key" ON "inventory_transfer_lines"("transfer_id", "stock_key");
CREATE INDEX "inventory_transfer_lines_merchant_profile_id_transfer_id_idx" ON "inventory_transfer_lines"("merchant_profile_id", "transfer_id");
CREATE INDEX "inventory_transfer_lines_catalog_item_id_catalog_variant_id_idx" ON "inventory_transfer_lines"("catalog_item_id", "catalog_variant_id");

ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_source_location_id_fkey" FOREIGN KEY ("source_location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_destination_location_id_fkey" FOREIGN KEY ("destination_location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_transfer_lines" ADD CONSTRAINT "inventory_transfer_lines_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_transfer_lines" ADD CONSTRAINT "inventory_transfer_lines_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "inventory_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_transfer_lines" ADD CONSTRAINT "inventory_transfer_lines_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_transfer_lines" ADD CONSTRAINT "inventory_transfer_lines_catalog_variant_id_fkey" FOREIGN KEY ("catalog_variant_id") REFERENCES "catalog_item_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_locations_differ_check" CHECK ("source_location_id" <> "destination_location_id");
ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_version_positive_check" CHECK ("version" > 0);
ALTER TABLE "inventory_transfer_lines" ADD CONSTRAINT "inventory_transfer_lines_quantities_check" CHECK ("requested_quantity" > 0 AND ("received_quantity" IS NULL OR "received_quantity" >= 0) AND ("variance_quantity" IS NULL OR "variance_quantity" = "received_quantity" - "requested_quantity"));
-- PrismaUnsupportedEnd

-- PrismaUnsupportedStart
CREATE FUNCTION prevent_terminal_inventory_transfer_mutation() RETURNS trigger AS $$
BEGIN
  IF OLD."status" IN ('RECEIVED', 'CANCELLED') THEN RAISE EXCEPTION 'received or cancelled inventory transfers are immutable'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER inventory_transfers_terminal_immutable BEFORE UPDATE OR DELETE ON "inventory_transfers" FOR EACH ROW EXECUTE FUNCTION prevent_terminal_inventory_transfer_mutation();

CREATE FUNCTION prevent_terminal_inventory_transfer_line_mutation() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "inventory_transfers" WHERE "id" = OLD."transfer_id" AND "status" IN ('RECEIVED', 'CANCELLED')) THEN RAISE EXCEPTION 'terminal inventory transfer lines are immutable'; END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER inventory_transfer_lines_terminal_immutable BEFORE UPDATE OR DELETE ON "inventory_transfer_lines" FOR EACH ROW EXECUTE FUNCTION prevent_terminal_inventory_transfer_line_mutation();
-- PrismaUnsupportedEnd
