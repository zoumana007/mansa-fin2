-- Separate financial revision. This migration deliberately does not enable payment.
CREATE TABLE "tontine_reduced_payout_preparations" (
  "id" UUID NOT NULL PRIMARY KEY,
  "public_reference" VARCHAR(50) NOT NULL,
  "decision_id" UUID NOT NULL,
  "round_id" UUID NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING_REVIEW',
  "snapshot" JSONB NOT NULL,
  "snapshot_hash" CHAR(64) NOT NULL,
  "prepared_by_user_id" UUID NOT NULL,
  "compliance_reviewer_id" UUID,
  "fraud_reviewer_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_reduced_status" CHECK ("status" IN ('PENDING_REVIEW','APPROVED','REJECTED')),
  CONSTRAINT "tontine_reduced_hash" CHECK ("snapshot_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "tontine_reduced_reference" CHECK ("public_reference" ~ '^tnrp_[A-Za-z0-9_-]{1,45}$'),
  CONSTRAINT "tontine_reduced_review_order" CHECK ("fraud_reviewer_id" IS NULL OR "compliance_reviewer_id" IS NOT NULL),
  CONSTRAINT "tontine_reduced_independence" CHECK (
    ("compliance_reviewer_id" IS NULL OR "compliance_reviewer_id" <> "prepared_by_user_id") AND
    ("fraud_reviewer_id" IS NULL OR "fraud_reviewer_id" <> "prepared_by_user_id") AND
    ("fraud_reviewer_id" IS NULL OR "fraud_reviewer_id" <> "compliance_reviewer_id")
  ),
  CONSTRAINT "tontine_reduced_approval" CHECK ("status" <> 'APPROVED' OR
    ("compliance_reviewer_id" IS NOT NULL AND "fraud_reviewer_id" IS NOT NULL))
);
CREATE UNIQUE INDEX "tontine_reduced_payout_preparations_public_reference_key" ON "tontine_reduced_payout_preparations"("public_reference");
CREATE UNIQUE INDEX "tontine_reduced_payout_preparations_decision_id_key" ON "tontine_reduced_payout_preparations"("decision_id");
CREATE INDEX "tontine_reduced_payout_preparations_round_id_created_at_idx" ON "tontine_reduced_payout_preparations"("round_id","created_at");
ALTER TABLE "tontine_reduced_payout_preparations" ADD CONSTRAINT "tontine_reduced_decision_fkey" FOREIGN KEY("decision_id") REFERENCES "tontine_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_reduced_payout_preparations" ADD CONSTRAINT "tontine_reduced_round_fkey" FOREIGN KEY("round_id") REFERENCES "tontine_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_reduced_payout_preparations" ADD CONSTRAINT "tontine_reduced_preparer_fkey" FOREIGN KEY("prepared_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_reduced_payout_preparations" ADD CONSTRAINT "tontine_reduced_compliance_fkey" FOREIGN KEY("compliance_reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_reduced_payout_preparations" ADD CONSTRAINT "tontine_reduced_fraud_fkey" FOREIGN KEY("fraud_reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "protect_tontine_reduced_preparation"() RETURNS TRIGGER AS $$
DECLARE consent RECORD; source RECORD; prior RECORD; plan JSONB; amounts JSONB; allocation JSONB;
  reviewer UUID; gross BIGINT; fee BIGINT; tax BIGINT; commission BIGINT; net BIGINT;
  allocated NUMERIC := 0; shares INTEGER := 0; voters JSONB; excluded JSONB;
BEGIN
  IF TG_OP='DELETE' THEN
    RAISE EXCEPTION 'Reduced payout history cannot be deleted' USING ERRCODE='23514';
  END IF;
  IF TG_OP='INSERT' AND (NEW."status"<>'PENDING_REVIEW' OR NEW."compliance_reviewer_id" IS NOT NULL OR NEW."fraud_reviewer_id" IS NOT NULL) THEN
    RAISE EXCEPTION 'Reduced preparation starts with new reviews' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW."id" IS DISTINCT FROM OLD."id" OR NEW."public_reference" IS DISTINCT FROM OLD."public_reference"
      OR NEW."decision_id" IS DISTINCT FROM OLD."decision_id" OR NEW."round_id" IS DISTINCT FROM OLD."round_id"
      OR NEW."snapshot" IS DISTINCT FROM OLD."snapshot" OR NEW."snapshot_hash" IS DISTINCT FROM OLD."snapshot_hash"
      OR NEW."prepared_by_user_id" IS DISTINCT FROM OLD."prepared_by_user_id" OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
      RAISE EXCEPTION 'Reduced payout evidence is immutable' USING ERRCODE='23514';
    END IF;
    IF OLD."status" IN ('APPROVED','REJECTED') AND NEW IS DISTINCT FROM OLD THEN
      RAISE EXCEPTION 'Final reduced preparation is immutable' USING ERRCODE='23514';
    END IF;
    IF (OLD."compliance_reviewer_id" IS NOT NULL AND NEW."compliance_reviewer_id" IS DISTINCT FROM OLD."compliance_reviewer_id")
      OR (OLD."fraud_reviewer_id" IS NOT NULL AND NEW."fraud_reviewer_id" IS DISTINCT FROM OLD."fraud_reviewer_id") THEN
      RAISE EXCEPTION 'Reduced reviewers cannot be replaced' USING ERRCODE='23514';
    END IF;
    IF OLD."compliance_reviewer_id" IS NULL AND NEW."fraud_reviewer_id" IS NOT NULL THEN
      RAISE EXCEPTION 'Reduced reviews must be sequential' USING ERRCODE='23514';
    END IF;
    IF NEW."status"='REJECTED' AND NEW."compliance_reviewer_id" IS NOT DISTINCT FROM OLD."compliance_reviewer_id"
      AND NEW."fraud_reviewer_id" IS NOT DISTINCT FROM OLD."fraud_reviewer_id" THEN
      RAISE EXCEPTION 'Reduced rejection requires a new review' USING ERRCODE='23514';
    END IF;
    -- Allow a reviewer to refuse a stale dossier; refusal never authorizes money movement.
    IF NEW."status"='REJECTED' THEN
      FOREACH reviewer IN ARRAY ARRAY[NEW."compliance_reviewer_id", NEW."fraud_reviewer_id"] LOOP
        IF reviewer IS NOT NULL AND NEW."snapshot"->'excludedUserIds' ? reviewer::TEXT THEN
          RAISE EXCEPTION 'Reduced reviewers must be independent of proposer and members' USING ERRCODE='23514';
        END IF;
      END LOOP;
      RETURN NEW;
    END IF;
  END IF;
  SELECT * INTO consent FROM "tontine_decisions" WHERE "id"=NEW."decision_id" FOR SHARE;
  SELECT * INTO source FROM "tontine_rounds" WHERE "id"=NEW."round_id" FOR SHARE;
  plan := NEW."snapshot"->'plan';
  IF consent."type" IS DISTINCT FROM 'REFUND_ROUND_REPLAN' OR consent."status" IS DISTINCT FROM 'APPROVED'
    OR consent."payload"->>'mode' IS DISTINCT FROM 'REDUCED_PAYOUT'
    OR consent."tontine_id" IS DISTINCT FROM source."tontine_id"
    OR NEW."snapshot"->>'operation' IS DISTINCT FROM 'REDUCED_PAYOUT_PREPARATION'
    OR NEW."snapshot"->>'version' IS DISTINCT FROM '1'
    OR NEW."snapshot"->>'decisionReference' IS DISTINCT FROM consent."public_reference"
    OR plan IS DISTINCT FROM consent."payload"
    OR plan->>'roundNumber' IS DISTINCT FROM source."round_number"::TEXT
    OR source."payout_status"::TEXT IN ('PAID','PROCESSING','PARTIALLY_PAID','REVERSED','CANCELLED')
    OR source."due_at" IS DISTINCT FROM (plan->>'previousDueAt')::TIMESTAMPTZ
    OR source."expected_gross_amount" IS DISTINCT FROM (plan->>'originalGross')::BIGINT
    OR source."confirmed_gross_amount" IS DISTINCT FROM source."expected_gross_amount" THEN
    RAISE EXCEPTION 'Reduced preparation requires its approved unchanged source consent' USING ERRCODE='23514';
  END IF;
  voters := consent."quorum_rule"->'eligibleVoterUserIds';
  excluded := NEW."snapshot"->'excludedUserIds';
  IF jsonb_typeof(voters) IS DISTINCT FROM 'array' OR jsonb_typeof(excluded) IS DISTINCT FROM 'array'
    OR jsonb_array_length(voters)=0 OR jsonb_array_length(voters)>10000
    OR jsonb_array_length(excluded)>10001
    OR (SELECT count(DISTINCT v) FROM jsonb_array_elements_text(excluded) v) <> jsonb_array_length(excluded)
    OR NOT excluded ? consent."proposed_by_user_id"::TEXT
    OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(voters) v WHERE NOT excluded ? v)
    OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(excluded) v WHERE v<>consent."proposed_by_user_id"::TEXT AND NOT voters ? v)
    OR voters ? NEW."prepared_by_user_id"::TEXT
    OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(voters) v WHERE NOT EXISTS (
      SELECT 1 FROM "tontine_decision_votes" vote WHERE vote."decision_id"=consent."id" AND vote."voter_user_id"::TEXT=v AND vote."choice"='APPROVE')) THEN
    RAISE EXCEPTION 'Reduced preparation electorate is inconsistent' USING ERRCODE='23514';
  END IF;
  FOREACH reviewer IN ARRAY ARRAY[NEW."compliance_reviewer_id", NEW."fraud_reviewer_id"] LOOP
    IF reviewer IS NOT NULL AND excluded ? reviewer::TEXT THEN
      RAISE EXCEPTION 'Reduced reviewers must be independent of proposer and members' USING ERRCODE='23514';
    END IF;
  END LOOP;
  SELECT * INTO prior FROM "tontine_payouts" WHERE "round_id"=NEW."round_id";
  IF prior."id" IS NOT NULL THEN
    IF NEW."snapshot"->'originalPayout'->>'publicReference' IS DISTINCT FROM prior."public_reference"
      OR NEW."snapshot"->'originalPayout'->>'snapshotHash' IS DISTINCT FROM prior."snapshot_hash"::TEXT
      OR NEW."snapshot"->'originalPayout'->>'status' IS DISTINCT FROM prior."status"::TEXT
      OR prior."status"::TEXT IN ('PAID','PROCESSING','PARTIALLY_PAID','REVERSED') THEN
      RAISE EXCEPTION 'Original payout history must remain unchanged' USING ERRCODE='23514';
    END IF;
  ELSIF NEW."snapshot"->'originalPayout' IS DISTINCT FROM 'null'::JSONB THEN
    RAISE EXCEPTION 'Original payout proof is unavailable' USING ERRCODE='23514';
  END IF;
  amounts := NEW."snapshot"->'payout'->'amounts';
  IF NEW."snapshot"->'payout'->>'version' IS DISTINCT FROM '1'
    OR COALESCE(NEW."snapshot"->'payout'->>'evidenceHash','') !~ '^[a-f0-9]{64}$'
    OR COALESCE(NEW."snapshot"->'payout'->>'pricingRuleId','')=''
    OR COALESCE(NEW."snapshot"->'payout'->>'pricingVersion','') !~ '^[1-9][0-9]{0,9}$' THEN
    RAISE EXCEPTION 'Reduced pricing proof is invalid' USING ERRCODE='23514';
  END IF;
  FOREACH allocation IN ARRAY ARRAY[amounts->'gross',amounts->'fee',amounts->'tax',amounts->'commission',amounts->'net'] LOOP
    IF jsonb_typeof(allocation) IS DISTINCT FROM 'string' OR (allocation #>> '{}') !~ '^(0|[1-9][0-9]{0,18})$' THEN
      RAISE EXCEPTION 'Invalid reduced amount encoding' USING ERRCODE='23514';
    END IF;
  END LOOP;
  gross := (amounts->>'gross')::BIGINT; fee := (amounts->>'fee')::BIGINT; tax := (amounts->>'tax')::BIGINT;
  commission := (amounts->>'commission')::BIGINT; net := (amounts->>'net')::BIGINT;
  IF (fee>commission AND COALESCE(NEW."snapshot"->'payout'->>'feeAccountId','')='')
    OR (commission>0 AND COALESCE(NEW."snapshot"->'payout'->>'commissionAccountId','')='')
    OR (tax>0 AND COALESCE(NEW."snapshot"->'payout'->>'taxAccountId','')='') THEN
    RAISE EXCEPTION 'Reduced fee destinations are required' USING ERRCODE='23514';
  END IF;
  IF gross::TEXT IS DISTINCT FROM plan->>'remainingGross' OR net<=0 OR gross::NUMERIC<>net::NUMERIC+fee+tax OR commission>fee
    OR jsonb_typeof(amounts->'allocations') IS DISTINCT FROM 'array' OR jsonb_array_length(amounts->'allocations')=0
    OR jsonb_array_length(amounts->'allocations')>10000 THEN
    RAISE EXCEPTION 'Unbalanced reduced payout amounts' USING ERRCODE='23514';
  END IF;
  FOR allocation IN SELECT * FROM jsonb_array_elements(amounts->'allocations') LOOP
    IF COALESCE(allocation->>'amount','') !~ '^[1-9][0-9]{0,18}$' OR COALESCE(allocation->>'allocationBps','') !~ '^[1-9][0-9]{0,4}$'
      OR COALESCE(allocation->>'memberId','')='' OR COALESCE(allocation->>'walletId','')='' OR COALESCE(allocation->>'accountId','')=''
      OR (allocation->>'allocationBps')::INTEGER>10000 OR (allocation->>'amount')::NUMERIC*10000<>net::NUMERIC*(allocation->>'allocationBps')::INTEGER
      OR NOT excluded ? COALESCE(allocation->>'userId','') THEN
      RAISE EXCEPTION 'Invalid reduced shared allocation' USING ERRCODE='23514';
    END IF;
    allocated := allocated+(allocation->>'amount')::NUMERIC;
    shares := shares+(allocation->>'allocationBps')::INTEGER;
  END LOOP;
  IF allocated<>net OR shares<>10000 OR
    (SELECT count(DISTINCT a->>'memberId') FROM jsonb_array_elements(amounts->'allocations') a)<>jsonb_array_length(amounts->'allocations') OR
    (SELECT count(DISTINCT a->>'userId') FROM jsonb_array_elements(amounts->'allocations') a)<>jsonb_array_length(amounts->'allocations') OR
    (SELECT count(DISTINCT a->>'walletId') FROM jsonb_array_elements(amounts->'allocations') a)<>jsonb_array_length(amounts->'allocations') OR
    (SELECT count(DISTINCT a->>'accountId') FROM jsonb_array_elements(amounts->'allocations') a)<>jsonb_array_length(amounts->'allocations') THEN
    RAISE EXCEPTION 'Reduced shared allocations must cover the net once' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_reduced_preparation_guard" BEFORE INSERT OR UPDATE OR DELETE ON "tontine_reduced_payout_preparations"
  FOR EACH ROW EXECUTE FUNCTION "protect_tontine_reduced_preparation"();
