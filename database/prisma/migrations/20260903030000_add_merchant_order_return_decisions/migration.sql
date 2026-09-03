CREATE TABLE "merchant_order_return_commands" (
  "id" UUID NOT NULL,
  "return_id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "from_status" "MerchantOrderReturnStatus" NOT NULL,
  "to_status" "MerchantOrderReturnStatus" NOT NULL,
  "return_version" INTEGER NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "result_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_order_return_commands_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "merchant_order_return_commands_return_id_idempotency_key_ha_key" ON "merchant_order_return_commands"("return_id", "idempotency_key_hash");
CREATE INDEX "merchant_order_return_commands_merchant_created_idx" ON "merchant_order_return_commands"("merchant_profile_id", "created_at");

ALTER TABLE "merchant_order_return_commands" ADD CONSTRAINT "merchant_order_return_commands_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "merchant_order_returns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_return_commands" ADD CONSTRAINT "merchant_order_return_commands_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "merchant_order_return_commands" ADD CONSTRAINT "merchant_order_return_commands_version_check" CHECK ("return_version" > 1);

CREATE FUNCTION prevent_merchant_order_return_command_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'merchant order return command evidence is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "merchant_order_return_commands_append_only" BEFORE UPDATE OR DELETE ON "merchant_order_return_commands" FOR EACH ROW EXECUTE FUNCTION prevent_merchant_order_return_command_mutation();
-- PrismaUnsupportedEnd
