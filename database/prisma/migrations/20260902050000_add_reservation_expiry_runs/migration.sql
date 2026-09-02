CREATE TABLE "inventory_reservation_expiry_runs" (
  "id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "requested_limit" INTEGER NOT NULL,
  "processed_count" INTEGER NOT NULL,
  "cutoff_at" TIMESTAMPTZ(6) NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "result_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_reservation_expiry_runs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "inventory_expiry_runs_merchant_idempotency_key" ON "inventory_reservation_expiry_runs"("merchant_profile_id", "idempotency_key_hash");
CREATE INDEX "inventory_expiry_runs_merchant_cutoff_idx" ON "inventory_reservation_expiry_runs"("merchant_profile_id", "cutoff_at");

ALTER TABLE "inventory_reservation_expiry_runs" ADD CONSTRAINT "inventory_reservation_expiry_runs_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "inventory_reservation_expiry_runs" ADD CONSTRAINT "inventory_reservation_expiry_runs_limit_check" CHECK ("requested_limit" BETWEEN 1 AND 100);
ALTER TABLE "inventory_reservation_expiry_runs" ADD CONSTRAINT "inventory_reservation_expiry_runs_count_check" CHECK ("processed_count" >= 0 AND "processed_count" <= "requested_limit");
-- PrismaUnsupportedEnd
