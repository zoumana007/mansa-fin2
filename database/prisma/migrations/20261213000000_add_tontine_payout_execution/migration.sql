CREATE TABLE "tontine_payouts" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "round_id" UUID NOT NULL,
  "status" "TontinePayoutStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "snapshot" JSONB NOT NULL,
  "snapshot_hash" CHAR(64) NOT NULL,
  "prepared_by_user_id" UUID NOT NULL,
  "compliance_reviewer_id" UUID,
  "fraud_reviewer_id" UUID,
  "ledger_transaction_id" UUID,
  "paid_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_payouts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tontine_payouts_reviewers_distinct" CHECK (
    "compliance_reviewer_id" IS NULL OR "fraud_reviewer_id" IS NULL
    OR "compliance_reviewer_id" <> "fraud_reviewer_id"
  ),
  CONSTRAINT "tontine_payouts_paid_evidence" CHECK (
    "status" <> 'PAID' OR (
      "ledger_transaction_id" IS NOT NULL AND "paid_at" IS NOT NULL
      AND "compliance_reviewer_id" IS NOT NULL AND "fraud_reviewer_id" IS NOT NULL
    )
  ),
  CONSTRAINT "tontine_payouts_approved_evidence" CHECK (
    "status" NOT IN ('APPROVED', 'PROCESSING', 'PAID') OR (
      "compliance_reviewer_id" IS NOT NULL AND "fraud_reviewer_id" IS NOT NULL
    )
  )
);
CREATE UNIQUE INDEX "tontine_payouts_public_reference_key" ON "tontine_payouts"("public_reference");
CREATE UNIQUE INDEX "tontine_payouts_round_id_key" ON "tontine_payouts"("round_id");
CREATE UNIQUE INDEX "tontine_payouts_ledger_transaction_id_key" ON "tontine_payouts"("ledger_transaction_id");
CREATE INDEX "tontine_payouts_status_created_at_idx" ON "tontine_payouts"("status", "created_at");
ALTER TABLE "tontine_payouts" ADD CONSTRAINT "tontine_payouts_round_id_fkey"
  FOREIGN KEY ("round_id") REFERENCES "tontine_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_payouts" ADD CONSTRAINT "tontine_payouts_preparer_fkey"
  FOREIGN KEY ("prepared_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_payouts" ADD CONSTRAINT "tontine_payouts_compliance_reviewer_fkey"
  FOREIGN KEY ("compliance_reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_payouts" ADD CONSTRAINT "tontine_payouts_fraud_reviewer_fkey"
  FOREIGN KEY ("fraud_reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_payouts" ADD CONSTRAINT "tontine_payouts_ledger_transaction_fkey"
  FOREIGN KEY ("ledger_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "protect_tontine_payout_snapshot"() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."round_id" IS DISTINCT FROM OLD."round_id"
    OR NEW."public_reference" IS DISTINCT FROM OLD."public_reference"
    OR NEW."prepared_by_user_id" IS DISTINCT FROM OLD."prepared_by_user_id"
    OR NEW."snapshot" IS DISTINCT FROM OLD."snapshot"
    OR NEW."snapshot_hash" IS DISTINCT FROM OLD."snapshot_hash" THEN
    RAISE EXCEPTION 'Tontine payout preparation evidence is immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD."status" = 'PAID' AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'Paid tontine payouts are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_payout_snapshot_immutable"
  BEFORE UPDATE ON "tontine_payouts"
  FOR EACH ROW EXECUTE FUNCTION "protect_tontine_payout_snapshot"();
