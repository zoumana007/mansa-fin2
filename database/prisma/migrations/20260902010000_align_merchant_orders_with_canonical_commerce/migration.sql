CREATE TYPE "MerchantOrderChannel" AS ENUM ('CLIENT_APP', 'MERCHANT_APP', 'MERCHANT_WEB', 'POS', 'PUBLIC_WEB', 'PAYMENT_LINK', 'QR', 'API', 'JINI_ASSISTED', 'JINI_VOICE_ASSISTED', 'PUBLIC_SERVICE');
CREATE TYPE "MerchantOrderFulfillmentMode" AS ENUM ('IN_STORE', 'CLICK_AND_COLLECT', 'CURBSIDE_PICKUP', 'MERCHANT_DELIVERY', 'PARTNER_DELIVERY', 'CUSTOMER_CARRIER', 'DIGITAL_FULFILLMENT', 'SCHEDULED_SERVICE');
CREATE TYPE "MerchantOrderPaymentStatus" AS ENUM ('UNPAID', 'PENDING', 'AUTHORIZED', 'PARTIALLY_PAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED');
CREATE TYPE "MerchantOrderFulfillmentStatus" AS ENUM ('PENDING', 'READY', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNING', 'RETURNED');
CREATE TYPE "MerchantOrderLinePreparationStatus" AS ENUM ('PENDING', 'IN_PREPARATION', 'READY', 'FULFILLED', 'CANCELLED');

ALTER TYPE "MerchantOrderStatus" ADD VALUE 'PENDING_CONFIRMATION';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'ACCEPTED';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'IN_PREPARATION';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'PARTIALLY_FULFILLED';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'FULFILLED';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'REJECTED';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'EXPIRED';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'RETURN_REQUESTED';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'PARTIALLY_RETURNED';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'RETURNED';
ALTER TYPE "MerchantOrderStatus" ADD VALUE 'CLOSED';

ALTER TABLE "merchant_orders"
  ADD COLUMN "organization_id" UUID,
  ADD COLUMN "customer_id" UUID,
  ADD COLUMN "channel" "MerchantOrderChannel",
  ADD COLUMN "fulfillment_mode" "MerchantOrderFulfillmentMode",
  ADD COLUMN "payment_status" "MerchantOrderPaymentStatus" NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN "fulfillment_status" "MerchantOrderFulfillmentStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "environment" VARCHAR(30),
  ADD COLUMN "delivery_fee_amount" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "service_fee_amount" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "metadata" JSONB,
  ADD COLUMN "promised_at" TIMESTAMPTZ(6);

-- PrismaUnsupportedStart
UPDATE "merchant_orders" AS orders
SET
  "organization_id" = organizations."id",
  "environment" = merchants."environment",
  "channel" = CASE orders."type"
    WHEN 'COUNTER' THEN 'POS'::"MerchantOrderChannel"
    WHEN 'HUB' THEN 'CLIENT_APP'::"MerchantOrderChannel"
    WHEN 'ONLINE' THEN 'PUBLIC_WEB'::"MerchantOrderChannel"
    WHEN 'PHONE' THEN 'MERCHANT_APP'::"MerchantOrderChannel"
    WHEN 'INSTITUTIONAL' THEN 'PUBLIC_SERVICE'::"MerchantOrderChannel"
    ELSE 'MERCHANT_APP'::"MerchantOrderChannel"
  END,
  "fulfillment_mode" = CASE orders."type"
    WHEN 'DELIVERY' THEN 'MERCHANT_DELIVERY'::"MerchantOrderFulfillmentMode"
    WHEN 'TAKEAWAY' THEN 'CLICK_AND_COLLECT'::"MerchantOrderFulfillmentMode"
    WHEN 'RESERVATION' THEN 'SCHEDULED_SERVICE'::"MerchantOrderFulfillmentMode"
    ELSE 'IN_STORE'::"MerchantOrderFulfillmentMode"
  END
FROM "merchant_profiles" AS merchants
JOIN "pay_organizations" AS organizations ON organizations."merchant_profile_id" = merchants."id"
WHERE orders."merchant_profile_id" = merchants."id";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "merchant_orders"
    WHERE "organization_id" IS NULL OR "environment" IS NULL OR "channel" IS NULL OR "fulfillment_mode" IS NULL
  ) THEN
    RAISE EXCEPTION 'merchant order canonical alignment requires an organization for every existing merchant order';
  END IF;
END;
$$;

ALTER TABLE "merchant_orders"
  ALTER COLUMN "organization_id" SET NOT NULL,
  ALTER COLUMN "environment" SET NOT NULL,
  ALTER COLUMN "channel" SET NOT NULL,
  ALTER COLUMN "fulfillment_mode" SET NOT NULL;
-- PrismaUnsupportedEnd

ALTER TABLE "merchant_order_lines"
  ADD COLUMN "discount_amount" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "tax_amount" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "options_snapshot" JSONB,
  ADD COLUMN "preparation_status" "MerchantOrderLinePreparationStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "stock_reference" VARCHAR(120);

DROP INDEX "merchant_orders_merchant_profile_id_idempotency_key_hash_key";
CREATE UNIQUE INDEX "merchant_orders_merchant_profile_id_environment_idempotency_key" ON "merchant_orders"("merchant_profile_id", "environment", "idempotency_key_hash");
CREATE INDEX "merchant_orders_organization_id_environment_status_created__idx" ON "merchant_orders"("organization_id", "environment", "status", "created_at");
CREATE INDEX "merchant_orders_customer_id_created_at_idx" ON "merchant_orders"("customer_id", "created_at");

-- PrismaUnsupportedStart
ALTER TABLE "merchant_orders" DROP CONSTRAINT "merchant_orders_amounts_check";
ALTER TABLE "merchant_orders" ADD CONSTRAINT "merchant_orders_amounts_check" CHECK (
  "subtotal_amount" >= 0
  AND "discount_amount" >= 0
  AND "discount_amount" <= "subtotal_amount"
  AND "tax_amount" >= 0
  AND "tip_amount" >= 0
  AND "delivery_fee_amount" >= 0
  AND "service_fee_amount" >= 0
  AND "total_amount" = "subtotal_amount" - "discount_amount" + "tax_amount" + "tip_amount" + "delivery_fee_amount" + "service_fee_amount"
);
ALTER TABLE "merchant_order_lines" DROP CONSTRAINT "merchant_order_lines_amounts_check";
ALTER TABLE "merchant_order_lines" ADD CONSTRAINT "merchant_order_lines_amounts_check" CHECK (
  "quantity" > 0
  AND "unit_price_amount" >= 0
  AND "discount_amount" >= 0
  AND "tax_amount" >= 0
  AND "line_total_amount" = "quantity" * "unit_price_amount" - "discount_amount" + "tax_amount"
);
-- PrismaUnsupportedEnd

ALTER TABLE "merchant_orders" ADD CONSTRAINT "merchant_orders_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
COMMENT ON COLUMN "merchant_orders"."type" IS 'Legacy compatibility classification; canonical clients use channel and fulfillment_mode.';
COMMENT ON COLUMN "merchant_orders"."payment_status" IS 'Commercial projection only; Payment remains financially authoritative.';
COMMENT ON COLUMN "merchant_orders"."fulfillment_status" IS 'Order projection only; Fulfillment remains logistically authoritative.';
-- PrismaUnsupportedEnd
