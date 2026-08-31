CREATE TYPE "InventoryCountStatus" AS ENUM ('DRAFT', 'COUNTING', 'REVIEW', 'VALIDATED', 'CANCELLED');

CREATE TABLE "inventory_count_sessions" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "location_id" UUID NOT NULL,
  "status" "InventoryCountStatus" NOT NULL DEFAULT 'DRAFT',
  "label" VARCHAR(160) NOT NULL,
  "freeze_stock" BOOLEAN NOT NULL DEFAULT false,
  "created_by_user_id" UUID NOT NULL,
  "validated_by_user_id" UUID,
  "validation_reason" VARCHAR(500),
  "version" INTEGER NOT NULL DEFAULT 1,
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "validated_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "inventory_count_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "inventory_count_lines" (
  "id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "inventory_balance_id" UUID NOT NULL,
  "expected_quantity" BIGINT NOT NULL,
  "counted_quantity" BIGINT,
  "variance_quantity" BIGINT,
  "reason" VARCHAR(500),
  "counted_by_user_id" UUID,
  "counted_at" TIMESTAMPTZ(6),
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "inventory_count_lines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "inventory_count_sessions_public_reference_key" ON "inventory_count_sessions"("public_reference");
CREATE INDEX "inventory_count_sessions_merchant_profile_id_status_started_idx" ON "inventory_count_sessions"("merchant_profile_id", "status", "started_at");
CREATE INDEX "inventory_count_sessions_location_id_status_idx" ON "inventory_count_sessions"("location_id", "status");
CREATE UNIQUE INDEX "inventory_count_lines_session_id_inventory_balance_id_key" ON "inventory_count_lines"("session_id", "inventory_balance_id");
CREATE INDEX "inventory_count_lines_merchant_profile_id_session_id_idx" ON "inventory_count_lines"("merchant_profile_id", "session_id");

ALTER TABLE "inventory_count_sessions" ADD CONSTRAINT "inventory_count_sessions_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_count_sessions" ADD CONSTRAINT "inventory_count_sessions_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "inventory_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_count_sessions" ADD CONSTRAINT "inventory_count_sessions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_count_sessions" ADD CONSTRAINT "inventory_count_sessions_validated_by_user_id_fkey" FOREIGN KEY ("validated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_count_lines" ADD CONSTRAINT "inventory_count_lines_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_count_lines" ADD CONSTRAINT "inventory_count_lines_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "inventory_count_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_count_lines" ADD CONSTRAINT "inventory_count_lines_inventory_balance_id_fkey" FOREIGN KEY ("inventory_balance_id") REFERENCES "inventory_balances"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_count_lines" ADD CONSTRAINT "inventory_count_lines_counted_by_user_id_fkey" FOREIGN KEY ("counted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "inventory_count_sessions" ADD CONSTRAINT "inventory_count_sessions_version_check" CHECK ("version" > 0);
ALTER TABLE "inventory_count_sessions" ADD CONSTRAINT "inventory_count_sessions_validation_check" CHECK (
  ("status" = 'VALIDATED' AND "validated_by_user_id" IS NOT NULL AND "validated_at" IS NOT NULL AND length(trim("validation_reason")) >= 2)
  OR ("status" <> 'VALIDATED' AND "validated_by_user_id" IS NULL AND "validated_at" IS NULL)
);
ALTER TABLE "inventory_count_lines" ADD CONSTRAINT "inventory_count_lines_quantities_check" CHECK (
  "expected_quantity" >= 0 AND "counted_quantity" >= 0 AND
  (("counted_quantity" IS NULL AND "variance_quantity" IS NULL AND "counted_by_user_id" IS NULL AND "counted_at" IS NULL)
    OR ("counted_quantity" IS NOT NULL AND "variance_quantity" = "counted_quantity" - "expected_quantity" AND "counted_by_user_id" IS NOT NULL AND "counted_at" IS NOT NULL))
);
ALTER TABLE "inventory_count_lines" ADD CONSTRAINT "inventory_count_lines_variance_reason_check" CHECK ("variance_quantity" IS NULL OR "variance_quantity" = 0 OR length(trim("reason")) >= 2);
ALTER TABLE "inventory_count_lines" ADD CONSTRAINT "inventory_count_lines_version_check" CHECK ("version" > 0);

CREATE FUNCTION prevent_validated_inventory_count_mutation() RETURNS trigger AS $$
BEGIN
  IF OLD."status" = 'VALIDATED' THEN
    RAISE EXCEPTION 'validated inventory counts are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "inventory_count_session_terminal_guard"
BEFORE UPDATE OR DELETE ON "inventory_count_sessions"
FOR EACH ROW EXECUTE FUNCTION prevent_validated_inventory_count_mutation();

CREATE FUNCTION prevent_final_inventory_count_line_mutation() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "inventory_count_sessions" WHERE "id" = CASE WHEN TG_OP = 'DELETE' THEN OLD."session_id" ELSE NEW."session_id" END AND "status" IN ('VALIDATED', 'CANCELLED')) THEN
    RAISE EXCEPTION 'final inventory count lines are immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "inventory_count_line_terminal_guard"
BEFORE INSERT OR UPDATE OR DELETE ON "inventory_count_lines"
FOR EACH ROW EXECUTE FUNCTION prevent_final_inventory_count_line_mutation();
-- PrismaUnsupportedEnd
