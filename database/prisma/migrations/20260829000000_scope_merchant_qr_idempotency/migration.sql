ALTER TABLE "merchant_qr_codes" ADD COLUMN "request_hash" CHAR(64);

DROP INDEX "merchant_qr_codes_transaction_reference_key";
CREATE UNIQUE INDEX "merchant_qr_codes_merchant_tx_ref_key"
  ON "merchant_qr_codes"("merchant_profile_id", "transaction_reference");
