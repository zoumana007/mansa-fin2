CREATE TABLE "tontine_refund_instructions" (
  "id" UUID NOT NULL PRIMARY KEY,
  "public_reference" VARCHAR(50) NOT NULL,
  "tontine_id" UUID NOT NULL REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "contribution_id" UUID NOT NULL REFERENCES "tontine_contributions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "idempotency_key" VARCHAR(150) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING_REVIEW',
  "amount" BIGINT NOT NULL CHECK ("amount" > 0),
  "snapshot" JSONB NOT NULL,
  "snapshot_hash" CHAR(64) NOT NULL,
  "maker_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "beneficiary_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "compliance_reviewer_id" UUID REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "fraud_reviewer_id" UUID REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_refund_status" CHECK ("status" IN ('PENDING_REVIEW','APPROVED','REJECTED')),
  CONSTRAINT "tontine_refund_independence" CHECK (
    ("compliance_reviewer_id" IS NULL OR ("compliance_reviewer_id" <> "maker_user_id" AND "compliance_reviewer_id" <> "beneficiary_user_id")) AND
    ("fraud_reviewer_id" IS NULL OR ("fraud_reviewer_id" <> "maker_user_id" AND "fraud_reviewer_id" <> "beneficiary_user_id")) AND
    ("compliance_reviewer_id" IS NULL OR "fraud_reviewer_id" IS NULL OR "compliance_reviewer_id" <> "fraud_reviewer_id")
  ),
  CONSTRAINT "tontine_refund_approval" CHECK ("status" <> 'APPROVED' OR ("compliance_reviewer_id" IS NOT NULL AND "fraud_reviewer_id" IS NOT NULL)),
  CONSTRAINT "tontine_refund_rejection" CHECK ("status" <> 'REJECTED' OR "compliance_reviewer_id" IS NOT NULL),
  CONSTRAINT "tontine_refund_review_order" CHECK ("fraud_reviewer_id" IS NULL OR "compliance_reviewer_id" IS NOT NULL)
);
CREATE UNIQUE INDEX "tontine_refund_instructions_public_reference_key" ON "tontine_refund_instructions"("public_reference");
CREATE UNIQUE INDEX "tontine_refund_instructions_tontine_id_idempotency_key_key" ON "tontine_refund_instructions"("tontine_id","idempotency_key");
CREATE INDEX "tontine_refund_instructions_contribution_id_status_idx" ON "tontine_refund_instructions"("contribution_id","status");
CREATE FUNCTION "protect_tontine_refund_instruction"() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Refund instruction history cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF NEW."tontine_id" IS DISTINCT FROM OLD."tontine_id" OR NEW."contribution_id" IS DISTINCT FROM OLD."contribution_id"
    OR NEW."public_reference" IS DISTINCT FROM OLD."public_reference" OR NEW."idempotency_key" IS DISTINCT FROM OLD."idempotency_key"
    OR NEW."request_hash" IS DISTINCT FROM OLD."request_hash" OR NEW."amount" IS DISTINCT FROM OLD."amount"
    OR NEW."snapshot" IS DISTINCT FROM OLD."snapshot" OR NEW."snapshot_hash" IS DISTINCT FROM OLD."snapshot_hash"
    OR NEW."maker_user_id" IS DISTINCT FROM OLD."maker_user_id" OR NEW."beneficiary_user_id" IS DISTINCT FROM OLD."beneficiary_user_id"
    OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
    RAISE EXCEPTION 'Refund instruction evidence is immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD."status" IN ('APPROVED','REJECTED') AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'Reviewed refund instructions are immutable' USING ERRCODE = '23514';
  END IF;
  IF (OLD."compliance_reviewer_id" IS NOT NULL AND NEW."compliance_reviewer_id" IS DISTINCT FROM OLD."compliance_reviewer_id")
    OR (OLD."fraud_reviewer_id" IS NOT NULL AND NEW."fraud_reviewer_id" IS DISTINCT FROM OLD."fraud_reviewer_id") THEN
    RAISE EXCEPTION 'Refund approvals cannot be replaced' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_refund_instruction_immutable" BEFORE UPDATE OR DELETE ON "tontine_refund_instructions"
FOR EACH ROW EXECUTE FUNCTION "protect_tontine_refund_instruction"();
