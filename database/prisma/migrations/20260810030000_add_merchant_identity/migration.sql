CREATE TYPE "MerchantStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'CLOSED');
CREATE TYPE "MerchantKybStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED', 'AUTOMATIC_REVIEW', 'MANUAL_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED', 'APPROVED', 'REJECTED', 'EXPIRED', 'SUSPENDED');

CREATE TABLE "merchant_profiles" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "owner_user_id" UUID NOT NULL,
  "settlement_wallet_id" UUID NOT NULL, "status" "MerchantStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
  "kyb_status" "MerchantKybStatus" NOT NULL DEFAULT 'NOT_STARTED', "trade_name" VARCHAR(200) NOT NULL,
  "legal_name" VARCHAR(250) NOT NULL, "category_code" VARCHAR(50) NOT NULL, "country_code" CHAR(2) NOT NULL,
  "currency_code" CHAR(3) NOT NULL, "environment" VARCHAR(30) NOT NULL, "status_reason" VARCHAR(500),
  "version" INTEGER NOT NULL DEFAULT 1, "activated_at" TIMESTAMPTZ(6), "suspended_at" TIMESTAMPTZ(6),
  "closed_at" TIMESTAMPTZ(6), "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "merchant_profiles_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "merchant_audit" (
  "id" UUID NOT NULL, "merchant_profile_id" UUID NOT NULL, "actor_user_id" UUID, "action" VARCHAR(150) NOT NULL,
  "reason" VARCHAR(500), "previous_value" JSONB, "new_value" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "merchant_audit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "merchant_profiles_public_reference_key" ON "merchant_profiles"("public_reference");
CREATE UNIQUE INDEX "merchant_profiles_owner_user_id_key" ON "merchant_profiles"("owner_user_id");
CREATE UNIQUE INDEX "merchant_profiles_settlement_wallet_id_key" ON "merchant_profiles"("settlement_wallet_id");
CREATE INDEX "merchant_profiles_status_kyb_status_country_code_environmen_idx" ON "merchant_profiles"("status", "kyb_status", "country_code", "environment");
CREATE INDEX "merchant_audit_merchant_profile_id_created_at_idx" ON "merchant_audit"("merchant_profile_id", "created_at");
CREATE INDEX "merchant_audit_actor_user_id_created_at_idx" ON "merchant_audit"("actor_user_id", "created_at");
ALTER TABLE "merchant_profiles" ADD CONSTRAINT "merchant_profiles_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_profiles" ADD CONSTRAINT "merchant_profiles_settlement_wallet_id_fkey" FOREIGN KEY ("settlement_wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_audit" ADD CONSTRAINT "merchant_audit_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_audit" ADD CONSTRAINT "merchant_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "merchant_profiles" ADD CONSTRAINT "merchant_profiles_values_valid" CHECK ("version" > 0);
CREATE FUNCTION protect_merchant_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'merchant audit is immutable'; END $$;
CREATE TRIGGER merchant_audit_immutable BEFORE UPDATE OR DELETE ON "merchant_audit" FOR EACH ROW EXECUTE FUNCTION protect_merchant_audit();
-- PrismaUnsupportedEnd
