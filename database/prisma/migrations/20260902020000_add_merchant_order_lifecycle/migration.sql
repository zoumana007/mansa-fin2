CREATE TABLE "merchant_order_commands" (
  "id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "from_status" "MerchantOrderStatus" NOT NULL,
  "to_status" "MerchantOrderStatus" NOT NULL,
  "order_version" INTEGER NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "result_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_order_commands_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "merchant_order_commands_order_id_idempotency_key_hash_key" ON "merchant_order_commands"("order_id", "idempotency_key_hash");
CREATE INDEX "merchant_order_commands_merchant_profile_id_created_at_idx" ON "merchant_order_commands"("merchant_profile_id", "created_at");
CREATE INDEX "merchant_order_commands_order_id_created_at_idx" ON "merchant_order_commands"("order_id", "created_at");

ALTER TABLE "merchant_order_commands" ADD CONSTRAINT "merchant_order_commands_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "merchant_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_commands" ADD CONSTRAINT "merchant_order_commands_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000978', 'merchant.order.manage', 'Gérer le cycle de vie des commandes de son commerce', true);

-- PrismaUnsupportedStart
ALTER TABLE "merchant_order_commands" ADD CONSTRAINT "merchant_order_commands_version_check" CHECK ("order_version" > 1);

CREATE FUNCTION prevent_merchant_order_command_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'merchant order command evidence is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "merchant_order_commands_append_only" BEFORE UPDATE OR DELETE ON "merchant_order_commands" FOR EACH ROW EXECUTE FUNCTION prevent_merchant_order_command_mutation();
-- PrismaUnsupportedEnd
