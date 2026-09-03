CREATE TYPE "MerchantOrderFulfillmentProofKind" AS ENUM ('PICKUP_HANDOFF', 'DELIVERY_COMPLETION');
CREATE TYPE "MerchantOrderFulfillmentProofMethod" AS ENUM ('OTP', 'QR', 'CUSTOMER_CONFIRMATION', 'PROVIDER_EVENT', 'MANUAL_ATTESTATION');

CREATE TABLE "merchant_order_fulfillment_proofs" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "merchant_profile_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "kind" "MerchantOrderFulfillmentProofKind" NOT NULL,
  "method" "MerchantOrderFulfillmentProofMethod" NOT NULL,
  "evidence_reference_hash" CHAR(64) NOT NULL,
  "idempotency_key_hash" CHAR(64) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "order_version" INTEGER NOT NULL,
  "recorded_by_user_id" UUID NOT NULL,
  "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_order_fulfillment_proofs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "merchant_order_fulfillment_proofs_public_reference_key" ON "merchant_order_fulfillment_proofs"("public_reference");
CREATE UNIQUE INDEX "merchant_order_fulfillment_proofs_order_id_kind_key" ON "merchant_order_fulfillment_proofs"("order_id", "kind");
CREATE UNIQUE INDEX "order_fulfillment_proofs_merchant_id_idempotency_key" ON "merchant_order_fulfillment_proofs"("merchant_profile_id", "idempotency_key_hash");
CREATE INDEX "order_fulfillment_proofs_merchant_id_recorded_idx" ON "merchant_order_fulfillment_proofs"("merchant_profile_id", "recorded_at");

ALTER TABLE "merchant_order_fulfillment_proofs" ADD CONSTRAINT "merchant_order_fulfillment_proofs_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_order_fulfillment_proofs" ADD CONSTRAINT "merchant_order_fulfillment_proofs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "merchant_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "merchant_order_fulfillment_proofs" ADD CONSTRAINT "merchant_order_fulfillment_proofs_version_check" CHECK ("order_version" > 0);

CREATE FUNCTION prevent_merchant_order_fulfillment_proof_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'merchant order fulfillment proof is immutable';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "merchant_order_fulfillment_proofs_immutable" BEFORE UPDATE OR DELETE ON "merchant_order_fulfillment_proofs" FOR EACH ROW EXECUTE FUNCTION prevent_merchant_order_fulfillment_proof_mutation();
-- PrismaUnsupportedEnd
