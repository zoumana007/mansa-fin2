BEGIN;
CREATE TABLE "client_savings_reconciliation_resolutions" (
  "id" UUID NOT NULL,
  "review_id" UUID NOT NULL,
  "ledger_transaction_id" UUID NOT NULL,
  "executed_by_user_id" UUID NOT NULL,
  "executed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reason" VARCHAR(1000) NOT NULL,
  "before_evidence_hash" CHAR(64) NOT NULL,
  "after_evidence_hash" CHAR(64) NOT NULL,
  "outcome" JSONB NOT NULL,
  CONSTRAINT "client_savings_reconciliation_resolutions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "savings_resolution_review_fk" FOREIGN KEY ("review_id") REFERENCES "client_savings_reconciliation_reviews"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "savings_resolution_ledger_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "savings_resolution_executor_fk" FOREIGN KEY ("executed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "savings_resolution_reason_check" CHECK (length(btrim(reason)) BETWEEN 5 AND 1000),
  CONSTRAINT "savings_resolution_hash_check" CHECK (before_evidence_hash ~ '^[a-f0-9]{64}$' AND after_evidence_hash ~ '^[a-f0-9]{64}$' AND before_evidence_hash<>after_evidence_hash)
);
CREATE UNIQUE INDEX "savings_resolution_review_key" ON "client_savings_reconciliation_resolutions"("review_id");
-- PrismaUnsupportedStart
CREATE FUNCTION protect_savings_reconciliation_resolution() RETURNS trigger AS $$
DECLARE r RECORD; l RECORD; target_ledger UUID; target_status TEXT;
BEGIN
  IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Savings resolution receipts are immutable'; END IF;
  SELECT * INTO r FROM client_savings_reconciliation_reviews WHERE id=NEW.review_id;
  IF NOT FOUND OR r.status<>'APPROVED' OR r.proposed_by_user_id=NEW.executed_by_user_id
    OR r.evidence_hash<>NEW.before_evidence_hash OR NEW.executed_at<r.reviewed_at THEN
    RAISE EXCEPTION 'Approved independent savings review required';
  END IF;
  SELECT * INTO l FROM ledger_transactions WHERE id=NEW.ledger_transaction_id;
  IF NOT FOUND OR l.status::TEXT<>'POSTED' OR l.posted_at IS NULL THEN RAISE EXCEPTION 'Posted savings evidence required'; END IF;
  IF r.withdrawal_request_id IS NOT NULL THEN
    SELECT ledger_transaction_id,status::TEXT INTO target_ledger,target_status FROM client_savings_vault_withdrawal_requests WHERE id=r.withdrawal_request_id;
    IF target_status IS DISTINCT FROM 'EXECUTED' THEN RAISE EXCEPTION 'Savings withdrawal is not repaired'; END IF;
  ELSE
    SELECT ledger_transaction_id,status::TEXT INTO target_ledger,target_status FROM client_savings_rule_runs WHERE id=r.rule_run_id;
    IF target_status IS DISTINCT FROM 'COMPLETED' THEN RAISE EXCEPTION 'Savings occurrence is not repaired'; END IF;
  END IF;
  IF target_ledger IS DISTINCT FROM NEW.ledger_transaction_id THEN RAISE EXCEPTION 'Savings resolution Ledger mismatch'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER savings_resolution_immutable BEFORE INSERT OR UPDATE OR DELETE ON "client_savings_reconciliation_resolutions"
 FOR EACH ROW EXECUTE FUNCTION protect_savings_reconciliation_resolution();
-- PrismaUnsupportedEnd
-- SeedReferenceData
INSERT INTO "permissions" ("id","code","description","critical") VALUES
('f3e40f32-a6c1-4bca-a0de-1dd923c2ca03','savings.reconciliation.execute','Réparer les métadonnées épargne sur preuve Ledger validée',true);
COMMIT;
