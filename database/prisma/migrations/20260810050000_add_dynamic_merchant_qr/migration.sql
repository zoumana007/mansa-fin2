CREATE TYPE "MerchantQrStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'CANCELLED', 'EXPIRED');
CREATE TABLE "merchant_qr_codes" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "merchant_profile_id" UUID NOT NULL,
  "status" "MerchantQrStatus" NOT NULL DEFAULT 'ACTIVE', "amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL, "country_code" CHAR(2) NOT NULL, "environment" VARCHAR(30) NOT NULL,
  "transaction_reference" VARCHAR(100) NOT NULL, "nonce_hash" CHAR(64) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL, "consumed_at" TIMESTAMPTZ(6), "cancelled_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_qr_codes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "merchant_qr_codes_public_reference_key" ON "merchant_qr_codes"("public_reference");
CREATE UNIQUE INDEX "merchant_qr_codes_transaction_reference_key" ON "merchant_qr_codes"("transaction_reference");
CREATE UNIQUE INDEX "merchant_qr_codes_nonce_hash_key" ON "merchant_qr_codes"("nonce_hash");
CREATE INDEX "merchant_qr_codes_merchant_profile_id_status_expires_at_idx" ON "merchant_qr_codes"("merchant_profile_id", "status", "expires_at");
CREATE INDEX "merchant_qr_codes_environment_transaction_reference_idx" ON "merchant_qr_codes"("environment", "transaction_reference");
ALTER TABLE "merchant_qr_codes" ADD CONSTRAINT "merchant_qr_codes_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- PrismaUnsupportedStart
ALTER TABLE "merchant_qr_codes" ADD CONSTRAINT "merchant_qr_codes_values_valid" CHECK ("amount" > 0 AND "expires_at" > "created_at");
-- PrismaUnsupportedEnd
INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000967', 'merchant.qr.create', 'Créer un QR commerçant dynamique', true),
  ('00000000-0000-4000-8000-000000000968', 'merchant.qr.resolve', 'Valider et résoudre un QR commerçant', false);
