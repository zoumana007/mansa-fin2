-- Subscription promotions are intentionally separated from the Loyalty module:
-- they influence invoice pricing and need independent audit and anti-abuse data.
CREATE TYPE "SubscriptionCouponStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'EXPIRED', 'ARCHIVED');
CREATE TYPE "SubscriptionCouponDiscountType" AS ENUM ('FIXED_AMOUNT', 'PERCENTAGE');
CREATE TYPE "SubscriptionCouponDuration" AS ENUM ('ONCE', 'REPEATING', 'FOREVER');

ALTER TABLE "subscription_invoices" ADD COLUMN "discount_amount" BIGINT NOT NULL DEFAULT 0;

CREATE TABLE "subscription_coupons" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "owner_type" VARCHAR(50) NOT NULL,
  "owner_reference" VARCHAR(100) NOT NULL,
  "code" VARCHAR(100) NOT NULL,
  "status" "SubscriptionCouponStatus" NOT NULL DEFAULT 'DRAFT',
  "discount_type" "SubscriptionCouponDiscountType" NOT NULL,
  "discount_value" BIGINT NOT NULL,
  "duration" "SubscriptionCouponDuration" NOT NULL DEFAULT 'ONCE',
  "duration_cycles" INTEGER,
  "minimum_amount" BIGINT,
  "currency_code" CHAR(3),
  "valid_from" TIMESTAMPTZ(6),
  "valid_until" TIMESTAMPTZ(6),
  "maximum_redemptions" INTEGER,
  "consumed_redemptions" INTEGER NOT NULL DEFAULT 0,
  "first_subscription_only" BOOLEAN NOT NULL DEFAULT false,
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_coupons_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "subscription_coupon_plans" (
  "coupon_id" UUID NOT NULL,
  "plan_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_coupon_plans_pkey" PRIMARY KEY ("coupon_id", "plan_id")
);

CREATE TABLE "subscription_coupon_redemptions" (
  "id" UUID NOT NULL,
  "coupon_id" UUID NOT NULL,
  "subscription_id" UUID NOT NULL,
  "subscriber_user_id" UUID NOT NULL,
  "applied_cycles" INTEGER NOT NULL DEFAULT 0,
  "redeemed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_coupon_redemptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_coupons_public_reference_key" ON "subscription_coupons"("public_reference");
CREATE UNIQUE INDEX "subscription_coupons_owner_type_owner_reference_code_key" ON "subscription_coupons"("owner_type", "owner_reference", "code");
CREATE INDEX "subscription_coupons_owner_type_owner_reference_status_valid_until_idx" ON "subscription_coupons"("owner_type", "owner_reference", "status", "valid_until");
CREATE INDEX "subscription_coupon_plans_plan_id_idx" ON "subscription_coupon_plans"("plan_id");
CREATE UNIQUE INDEX "subscription_coupon_redemptions_coupon_id_subscription_id_key" ON "subscription_coupon_redemptions"("coupon_id", "subscription_id");
CREATE INDEX "subscription_coupon_redemptions_subscriber_user_id_redeemed_at_idx" ON "subscription_coupon_redemptions"("subscriber_user_id", "redeemed_at");

ALTER TABLE "subscription_coupon_plans" ADD CONSTRAINT "subscription_coupon_plans_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "subscription_coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_coupon_plans" ADD CONSTRAINT "subscription_coupon_plans_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_coupon_redemptions" ADD CONSTRAINT "subscription_coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "subscription_coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_coupon_redemptions" ADD CONSTRAINT "subscription_coupon_redemptions_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
