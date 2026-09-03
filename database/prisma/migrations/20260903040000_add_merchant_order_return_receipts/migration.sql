CREATE TABLE "merchant_order_return_receipts" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "return_id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "proof_reference_hash" CHAR(64) NOT NULL,
  "resulting_status" "MerchantOrderReturnStatus" NOT NULL,
  "return_version" INTEGER NOT NULL,
  "received_by_user_id" UUID NOT NULL,
  "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_order_return_receipts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "merchant_order_return_receipt_lines" (
  "id" UUID NOT NULL,
  "receipt_id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "return_line_id" UUID NOT NULL,
  "inventory_movement_id" UUID,
  "quantity" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_order_return_receipt_lines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "merchant_order_return_receipts_public_reference_key" ON "merchant_order_return_receipts"("public_reference");
CREATE UNIQUE INDEX "merchant_order_return_receipts_merchant_idempotency_key" ON "merchant_order_return_receipts"("merchant_profile_id", "idempotency_key_hash");
CREATE INDEX "merchant_order_return_receipts_return_received_idx" ON "merchant_order_return_receipts"("return_id", "received_at");
CREATE UNIQUE INDEX "merchant_order_return_receipt_lines_receipt_id_return_line__key" ON "merchant_order_return_receipt_lines"("receipt_id", "return_line_id");
CREATE INDEX "merchant_order_return_receipt_lines_merchant_return_line_idx" ON "merchant_order_return_receipt_lines"("merchant_profile_id", "return_line_id");

ALTER TABLE "merchant_order_return_receipts" ADD CONSTRAINT "merchant_order_return_receipts_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "merchant_order_returns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_receipts" ADD CONSTRAINT "merchant_order_return_receipts_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_receipt_lines" ADD CONSTRAINT "merchant_order_return_receipt_lines_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "merchant_order_return_receipts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_receipt_lines" ADD CONSTRAINT "merchant_order_return_receipt_lines_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_receipt_lines" ADD CONSTRAINT "merchant_order_return_receipt_lines_return_line_id_fkey" FOREIGN KEY ("return_line_id") REFERENCES "merchant_order_return_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_receipt_lines" ADD CONSTRAINT "merchant_order_return_receipt_lines_inventory_movement_id_fkey" FOREIGN KEY ("inventory_movement_id") REFERENCES "inventory_movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "merchant_order_return_receipts" ADD CONSTRAINT "merchant_order_return_receipts_version_check" CHECK ("return_version" > 1);
ALTER TABLE "merchant_order_return_receipt_lines" ADD CONSTRAINT "merchant_order_return_receipt_lines_quantity_check" CHECK ("quantity" > 0);

CREATE FUNCTION prevent_merchant_order_return_receipt_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'merchant order return receipt evidence is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "merchant_order_return_receipts_append_only" BEFORE UPDATE OR DELETE ON "merchant_order_return_receipts" FOR EACH ROW EXECUTE FUNCTION prevent_merchant_order_return_receipt_mutation();
CREATE TRIGGER "merchant_order_return_receipt_lines_append_only" BEFORE UPDATE OR DELETE ON "merchant_order_return_receipt_lines" FOR EACH ROW EXECUTE FUNCTION prevent_merchant_order_return_receipt_mutation();
-- PrismaUnsupportedEnd
