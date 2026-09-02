ALTER TYPE "InventoryMovementType" ADD VALUE 'RESERVATION';
ALTER TYPE "InventoryMovementType" ADD VALUE 'RELEASE';

CREATE TYPE "InventoryReservationStatus" AS ENUM ('ACTIVE', 'RELEASED', 'EXPIRED', 'CONSUMED');

CREATE TABLE "inventory_reservations" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "location_id" UUID NOT NULL,
  "status" "InventoryReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "release_key_hash" CHAR(64),
  "release_request_hash" CHAR(64),
  "created_by_user_id" UUID NOT NULL,
  "released_by_user_id" UUID,
  "release_reason" VARCHAR(500),
  "version" INTEGER NOT NULL DEFAULT 1,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "released_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "inventory_reservations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "inventory_reservation_lines" (
  "id" UUID NOT NULL,
  "reservation_id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "inventory_balance_id" UUID NOT NULL,
  "order_line_id" UUID NOT NULL,
  "quantity" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_reservation_lines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "inventory_reservations_public_reference_key" ON "inventory_reservations"("public_reference");
CREATE UNIQUE INDEX "inventory_reservations_order_id_key" ON "inventory_reservations"("order_id");
CREATE UNIQUE INDEX "inventory_reservations_merchant_profile_id_idempotency_key__key" ON "inventory_reservations"("merchant_profile_id", "idempotency_key_hash");
CREATE INDEX "inventory_reservations_merchant_profile_id_status_expires_a_idx" ON "inventory_reservations"("merchant_profile_id", "status", "expires_at");
CREATE UNIQUE INDEX "inventory_reservation_lines_reservation_id_order_line_id_key" ON "inventory_reservation_lines"("reservation_id", "order_line_id");
CREATE INDEX "inventory_reservation_lines_inventory_balance_id_idx" ON "inventory_reservation_lines"("inventory_balance_id");

ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "merchant_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_reservation_lines" ADD CONSTRAINT "inventory_reservation_lines_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "inventory_reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_reservation_lines" ADD CONSTRAINT "inventory_reservation_lines_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_reservation_lines" ADD CONSTRAINT "inventory_reservation_lines_inventory_balance_id_fkey" FOREIGN KEY ("inventory_balance_id") REFERENCES "inventory_balances"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_reservation_lines" ADD CONSTRAINT "inventory_reservation_lines_order_line_id_fkey" FOREIGN KEY ("order_line_id") REFERENCES "merchant_order_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_version_check" CHECK ("version" > 0);
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_release_check" CHECK (("status" = 'ACTIVE' AND "released_at" IS NULL AND "release_key_hash" IS NULL) OR ("status" <> 'ACTIVE' AND "released_at" IS NOT NULL AND "release_key_hash" IS NOT NULL));
ALTER TABLE "inventory_reservation_lines" ADD CONSTRAINT "inventory_reservation_lines_quantity_check" CHECK ("quantity" > 0);
-- PrismaUnsupportedEnd
