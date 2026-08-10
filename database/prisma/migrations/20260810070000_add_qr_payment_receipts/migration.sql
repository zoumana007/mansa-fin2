CREATE TYPE "PaymentReceiptStatus" AS ENUM ('ISSUED');

CREATE TABLE "payment_receipts" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "verification_code" VARCHAR(64) NOT NULL,
  "payment_id" UUID NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "payer_user_id" UUID NOT NULL,
  "amount" BIGINT NOT NULL,
  "fee_amount" BIGINT NOT NULL,
  "total_amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "status" "PaymentReceiptStatus" NOT NULL DEFAULT 'ISSUED',
  "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_receipts_public_reference_key" ON "payment_receipts"("public_reference");
CREATE UNIQUE INDEX "payment_receipts_verification_code_key" ON "payment_receipts"("verification_code");
CREATE UNIQUE INDEX "payment_receipts_payment_id_key" ON "payment_receipts"("payment_id");
CREATE INDEX "payment_receipts_payer_user_id_issued_at_idx" ON "payment_receipts"("payer_user_id", "issued_at");
CREATE INDEX "payment_receipts_merchant_profile_id_issued_at_idx" ON "payment_receipts"("merchant_profile_id", "issued_at");
CREATE INDEX "payment_receipts_environment_issued_at_idx" ON "payment_receipts"("environment", "issued_at");

ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_payer_user_id_fkey" FOREIGN KEY ("payer_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_values_valid" CHECK (
  "amount" > 0 AND "fee_amount" >= 0 AND "total_amount" = "amount" + "fee_amount" AND "status" = 'ISSUED'
);
CREATE FUNCTION protect_payment_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'payment receipts are immutable';
END $$;
CREATE TRIGGER payment_receipts_immutable
BEFORE UPDATE OR DELETE ON "payment_receipts"
FOR EACH ROW EXECUTE FUNCTION protect_payment_receipt();
-- PrismaUnsupportedEnd
