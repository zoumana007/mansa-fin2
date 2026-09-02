ALTER TABLE "merchant_order_lines"
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "merchant_order_line_commands" (
  "id" UUID NOT NULL,
  "order_line_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "from_status" "MerchantOrderLinePreparationStatus" NOT NULL,
  "to_status" "MerchantOrderLinePreparationStatus" NOT NULL,
  "line_version" INTEGER NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "result_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_order_line_commands_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "merchant_order_line_commands_order_line_id_idempotency_key__key" ON "merchant_order_line_commands"("order_line_id", "idempotency_key_hash");
CREATE INDEX "merchant_order_line_commands_merchant_profile_id_created_at_idx" ON "merchant_order_line_commands"("merchant_profile_id", "created_at");
CREATE INDEX "merchant_order_line_commands_order_id_created_at_idx" ON "merchant_order_line_commands"("order_id", "created_at");

ALTER TABLE "merchant_order_line_commands" ADD CONSTRAINT "merchant_order_line_commands_order_line_id_fkey" FOREIGN KEY ("order_line_id") REFERENCES "merchant_order_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_line_commands" ADD CONSTRAINT "merchant_order_line_commands_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "merchant_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_line_commands" ADD CONSTRAINT "merchant_order_line_commands_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "merchant_order_lines" ADD CONSTRAINT "merchant_order_lines_version_check" CHECK ("version" > 0);
ALTER TABLE "merchant_order_line_commands" ADD CONSTRAINT "merchant_order_line_commands_version_check" CHECK ("line_version" > 1);

CREATE FUNCTION prevent_merchant_order_line_command_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'merchant order line command evidence is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "merchant_order_line_commands_append_only" BEFORE UPDATE OR DELETE ON "merchant_order_line_commands" FOR EACH ROW EXECUTE FUNCTION prevent_merchant_order_line_command_mutation();
-- PrismaUnsupportedEnd
