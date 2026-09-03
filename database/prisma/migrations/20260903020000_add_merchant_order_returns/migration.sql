CREATE TYPE "MerchantOrderReturnStatus" AS ENUM ('REQUESTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'REJECTED', 'CANCELLED', 'CLOSED');
CREATE TYPE "MerchantOrderReturnMethod" AS ENUM ('IN_STORE_DROP_OFF', 'MERCHANT_PICKUP', 'PARTNER_CARRIER', 'CUSTOMER_CARRIER', 'DIGITAL_RESOLUTION');

CREATE TABLE "merchant_order_returns" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "status" "MerchantOrderReturnStatus" NOT NULL DEFAULT 'REQUESTED',
  "method" "MerchantOrderReturnMethod" NOT NULL,
  "reason_code" VARCHAR(80) NOT NULL,
  "reason_details" VARCHAR(500),
  "evidence_reference_hash" CHAR(64),
  "refund_reference" VARCHAR(120),
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "order_version" INTEGER NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_by_user_id" UUID NOT NULL,
  "decided_by_user_id" UUID,
  "decision_reason" VARCHAR(500),
  "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decided_at" TIMESTAMPTZ(6),
  "completed_at" TIMESTAMPTZ(6),
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "merchant_order_returns_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "merchant_order_return_lines" (
  "id" UUID NOT NULL,
  "return_id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "order_line_id" UUID NOT NULL,
  "requested_quantity" BIGINT NOT NULL,
  "received_quantity" BIGINT NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_order_return_lines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "merchant_order_returns_public_reference_key" ON "merchant_order_returns"("public_reference");
CREATE UNIQUE INDEX "merchant_order_returns_merchant_id_idempotency_key" ON "merchant_order_returns"("merchant_profile_id", "idempotency_key_hash");
CREATE INDEX "merchant_order_returns_merchant_status_requested_idx" ON "merchant_order_returns"("merchant_profile_id", "status", "requested_at");
CREATE INDEX "merchant_order_returns_order_requested_idx" ON "merchant_order_returns"("order_id", "requested_at");
CREATE UNIQUE INDEX "merchant_order_return_lines_return_id_order_line_id_key" ON "merchant_order_return_lines"("return_id", "order_line_id");
CREATE INDEX "merchant_order_return_lines_merchant_order_line_idx" ON "merchant_order_return_lines"("merchant_profile_id", "order_line_id");

ALTER TABLE "merchant_order_returns" ADD CONSTRAINT "merchant_order_returns_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_returns" ADD CONSTRAINT "merchant_order_returns_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "merchant_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_lines" ADD CONSTRAINT "merchant_order_return_lines_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "merchant_order_returns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_lines" ADD CONSTRAINT "merchant_order_return_lines_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_lines" ADD CONSTRAINT "merchant_order_return_lines_order_line_id_fkey" FOREIGN KEY ("order_line_id") REFERENCES "merchant_order_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "merchant_order_returns" ADD CONSTRAINT "merchant_order_returns_versions_check" CHECK ("order_version" > 0 AND "version" > 0);
ALTER TABLE "merchant_order_return_lines" ADD CONSTRAINT "merchant_order_return_lines_quantities_check" CHECK ("requested_quantity" > 0 AND "received_quantity" >= 0 AND "received_quantity" <= "requested_quantity");
-- PrismaUnsupportedEnd
