ALTER TYPE "PaymentType" ADD VALUE 'QR';

ALTER TABLE "merchant_qr_codes" ADD COLUMN "payment_id" UUID;
CREATE UNIQUE INDEX "merchant_qr_codes_payment_id_key" ON "merchant_qr_codes"("payment_id");
ALTER TABLE "merchant_qr_codes" ADD CONSTRAINT "merchant_qr_codes_payment_id_fkey"
  FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "merchant_qr_codes" ADD CONSTRAINT "merchant_qr_codes_consumption_valid" CHECK (
  ("status" = 'CONSUMED' AND "consumed_at" IS NOT NULL AND "payment_id" IS NOT NULL)
  OR ("status" <> 'CONSUMED' AND "consumed_at" IS NULL AND "payment_id" IS NULL)
);
-- PrismaUnsupportedEnd
