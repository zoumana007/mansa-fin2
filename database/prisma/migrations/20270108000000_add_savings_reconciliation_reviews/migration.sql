BEGIN;
CREATE TABLE "client_savings_reconciliation_reviews" (
  "id" UUID NOT NULL,
  "withdrawal_request_id" UUID,
  "rule_run_id" UUID,
  "evidence_hash" CHAR(64) NOT NULL,
  "diagnosis" JSONB NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  "proposed_by_user_id" UUID NOT NULL,
  "proposed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "proposal_reason" VARCHAR(1000) NOT NULL,
  "reviewed_by_user_id" UUID,
  "reviewed_at" TIMESTAMPTZ(6),
  "review_reason" VARCHAR(1000),
  CONSTRAINT "client_savings_reconciliation_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "savings_review_withdrawal_fk" FOREIGN KEY ("withdrawal_request_id") REFERENCES "client_savings_vault_withdrawal_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "savings_review_run_fk" FOREIGN KEY ("rule_run_id") REFERENCES "client_savings_rule_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "savings_review_maker_fk" FOREIGN KEY ("proposed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "savings_review_checker_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "savings_review_target_check" CHECK (num_nonnulls(withdrawal_request_id,rule_run_id)=1),
  CONSTRAINT "savings_review_hash_check" CHECK (evidence_hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "savings_review_reason_check" CHECK (length(btrim(proposal_reason)) BETWEEN 5 AND 1000),
  CONSTRAINT "savings_review_decision_check" CHECK (
    (status='OPEN' AND reviewed_by_user_id IS NULL AND reviewed_at IS NULL AND review_reason IS NULL) OR
    (status IN ('APPROVED','REJECTED') AND reviewed_by_user_id IS NOT NULL AND reviewed_by_user_id<>proposed_by_user_id
      AND reviewed_at IS NOT NULL AND reviewed_at>=proposed_at AND review_reason IS NOT NULL AND length(btrim(review_reason)) BETWEEN 5 AND 1000)
  )
);
CREATE UNIQUE INDEX "savings_review_withdrawal_evidence_key" ON "client_savings_reconciliation_reviews"("withdrawal_request_id","evidence_hash");
CREATE UNIQUE INDEX "savings_review_run_evidence_key" ON "client_savings_reconciliation_reviews"("rule_run_id","evidence_hash");
CREATE INDEX "savings_review_status_proposed_idx" ON "client_savings_reconciliation_reviews"("status","proposed_at");

-- PrismaUnsupportedStart
CREATE FUNCTION protect_savings_reconciliation_review() RETURNS trigger AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Savings review history is immutable'; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.status<>'OPEN' THEN RAISE EXCEPTION 'Savings review must start open'; END IF;
  ELSE
    IF OLD.status<>'OPEN' OR NEW.status NOT IN ('APPROVED','REJECTED') OR
      (to_jsonb(NEW)-ARRAY['status','reviewed_by_user_id','reviewed_at','review_reason']) IS DISTINCT FROM
      (to_jsonb(OLD)-ARRAY['status','reviewed_by_user_id','reviewed_at','review_reason']) THEN
      RAISE EXCEPTION 'Savings review evidence and final decisions are immutable';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER savings_review_immutable BEFORE INSERT OR UPDATE OR DELETE ON "client_savings_reconciliation_reviews"
  FOR EACH ROW EXECUTE FUNCTION protect_savings_reconciliation_review();
-- PrismaUnsupportedEnd

-- SeedReferenceData
INSERT INTO "permissions" ("id","code","description","critical") VALUES
('f3e40f32-a6c1-4bca-a0de-1dd923c2ca01','savings.reconciliation.propose','Proposer une revue de preuve épargne',true),
('f3e40f32-a6c1-4bca-a0de-1dd923c2ca02','savings.reconciliation.decide','Valider une revue de preuve épargne distincte',true);
COMMIT;
