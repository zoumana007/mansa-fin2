CREATE TYPE "TransferReceiptStatus" AS ENUM ('ISSUED');

CREATE TABLE "transfer_receipts" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "verification_code" VARCHAR(64) NOT NULL,
  "transfer_id" UUID NOT NULL,
  "sender_user_id" UUID NOT NULL,
  "recipient_user_id" UUID NOT NULL,
  "amount" BIGINT NOT NULL,
  "fee_amount" BIGINT NOT NULL,
  "tax_amount" BIGINT NOT NULL,
  "total_amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "status" "TransferReceiptStatus" NOT NULL DEFAULT 'ISSUED',
  "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "transfer_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "transfer_receipts_public_reference_key" ON "transfer_receipts"("public_reference");
CREATE UNIQUE INDEX "transfer_receipts_verification_code_key" ON "transfer_receipts"("verification_code");
CREATE UNIQUE INDEX "transfer_receipts_transfer_id_key" ON "transfer_receipts"("transfer_id");
CREATE INDEX "transfer_receipts_sender_user_id_issued_at_idx" ON "transfer_receipts"("sender_user_id", "issued_at");
CREATE INDEX "transfer_receipts_recipient_user_id_issued_at_idx" ON "transfer_receipts"("recipient_user_id", "issued_at");
CREATE INDEX "transfer_receipts_environment_issued_at_idx" ON "transfer_receipts"("environment", "issued_at");

ALTER TABLE "transfer_receipts" ADD CONSTRAINT "transfer_receipts_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "transfer_receipts" ADD CONSTRAINT "transfer_receipts_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "transfer_receipts" ADD CONSTRAINT "transfer_receipts_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "transfer_receipts" ADD CONSTRAINT "transfer_receipts_values_valid" CHECK (
  "amount" > 0 AND "fee_amount" >= 0 AND "tax_amount" >= 0
  AND "total_amount" = "amount" + "fee_amount" + "tax_amount"
  AND "status" = 'ISSUED'
);
CREATE FUNCTION protect_transfer_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'transfer receipts are immutable';
END $$;
CREATE TRIGGER transfer_receipts_immutable
BEFORE UPDATE OR DELETE ON "transfer_receipts"
FOR EACH ROW EXECUTE FUNCTION protect_transfer_receipt();
-- PrismaUnsupportedEnd
