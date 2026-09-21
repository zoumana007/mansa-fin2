CREATE TYPE "LoyaltyCouponStatus" AS ENUM ('DRAFT', 'ACTIVE', 'RESERVED', 'REDEEMED', 'EXPIRED', 'PAUSED', 'CANCELLED');
CREATE TYPE "LoyaltyCouponType" AS ENUM ('FIXED_DISCOUNT', 'PERCENTAGE_DISCOUNT', 'FREE_ITEM', 'FREE_SERVICE', 'BONUS_POINTS', 'BONUS_CASHBACK', 'PARTNER_BENEFIT');
CREATE TABLE "loyalty_coupons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "program_id" UUID NOT NULL, "campaign_id" UUID, "holder_user_id" UUID, "code" VARCHAR(100) NOT NULL, "type" "LoyaltyCouponType" NOT NULL, "status" "LoyaltyCouponStatus" NOT NULL DEFAULT 'DRAFT', "value" JSONB NOT NULL, "restrictions" JSONB, "valid_from" TIMESTAMPTZ(6), "valid_until" TIMESTAMPTZ(6), "maximum_uses" INTEGER NOT NULL DEFAULT 1, "consumed_uses" INTEGER NOT NULL DEFAULT 0, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_coupons_pkey" PRIMARY KEY ("id"), CONSTRAINT "loyalty_coupons_usage_check" CHECK ("maximum_uses" > 0 AND "consumed_uses" >= 0 AND "consumed_uses" <= "maximum_uses"), CONSTRAINT "loyalty_coupons_validity_check" CHECK ("valid_until" IS NULL OR "valid_from" IS NULL OR "valid_until" > "valid_from")
);
CREATE TABLE "loyalty_coupon_redemptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "coupon_id" UUID NOT NULL, "user_id" UUID NOT NULL, "source_reference" VARCHAR(160) NOT NULL, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "loyalty_coupon_redemptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "loyalty_coupons_program_id_code_key" ON "loyalty_coupons"("program_id", "code");
CREATE INDEX "loyalty_coupons_holder_user_id_status_valid_until_idx" ON "loyalty_coupons"("holder_user_id", "status", "valid_until");
CREATE UNIQUE INDEX "loyalty_coupon_redemptions_coupon_id_source_reference_key" ON "loyalty_coupon_redemptions"("coupon_id", "source_reference");
CREATE INDEX "loyalty_coupon_redemptions_user_id_created_at_idx" ON "loyalty_coupon_redemptions"("user_id", "created_at");
ALTER TABLE "loyalty_coupons" ADD CONSTRAINT "loyalty_coupons_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "loyalty_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_coupons" ADD CONSTRAINT "loyalty_coupons_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "loyalty_campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_coupon_redemptions" ADD CONSTRAINT "loyalty_coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "loyalty_coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_coupon_redemptions" ADD CONSTRAINT "loyalty_coupon_redemptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
