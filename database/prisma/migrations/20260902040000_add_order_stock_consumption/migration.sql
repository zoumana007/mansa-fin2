ALTER TABLE "inventory_reservations"
ADD COLUMN "consume_key_hash" CHAR(64),
ADD COLUMN "consume_request_hash" CHAR(64),
ADD COLUMN "consumed_by_user_id" UUID,
ADD COLUMN "consume_reason" VARCHAR(500),
ADD COLUMN "consumed_at" TIMESTAMPTZ(6);

-- PrismaUnsupportedStart
ALTER TABLE "inventory_reservations" DROP CONSTRAINT "inventory_reservations_release_check";
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_resolution_check" CHECK (
  ("status" = 'ACTIVE' AND "released_at" IS NULL AND "release_key_hash" IS NULL AND "consumed_at" IS NULL AND "consume_key_hash" IS NULL)
  OR ("status" IN ('RELEASED', 'EXPIRED') AND "released_at" IS NOT NULL AND "release_key_hash" IS NOT NULL AND "consumed_at" IS NULL AND "consume_key_hash" IS NULL)
  OR ("status" = 'CONSUMED' AND "released_at" IS NULL AND "release_key_hash" IS NULL AND "consumed_at" IS NOT NULL AND "consume_key_hash" IS NOT NULL)
);
-- PrismaUnsupportedEnd
