-- Explicit operator authority, registered but never granted automatically.
INSERT INTO "permissions"("id","code","description","critical")
  VALUES ('d0bda229-736a-433e-9c8e-f6b3efff0ed7','tontine.payout.reduced.execute','Execute a unanimously consented reduced Tontine payout after new independent reviews',true)
  ON CONFLICT("code") DO UPDATE SET "critical"=true;

CREATE TABLE "tontine_reduced_payout_settlements" (
  "id" UUID NOT NULL PRIMARY KEY, "public_reference" VARCHAR(50) NOT NULL,
  "preparation_id" UUID NOT NULL, "round_id" UUID NOT NULL, "ledger_transaction_id" UUID NOT NULL,
  "executed_by_user_id" UUID NOT NULL, "preparation_snapshot_hash" CHAR(64) NOT NULL,
  "paid_at" TIMESTAMPTZ(6) NOT NULL, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tontine_reduced_settlement_reference" CHECK ("public_reference" ~ '^tnrpay_[A-Za-z0-9_-]{1,43}$'),
  CONSTRAINT "tontine_reduced_settlement_hash" CHECK ("preparation_snapshot_hash" ~ '^[a-f0-9]{64}$')
);
CREATE UNIQUE INDEX "tontine_reduced_payout_settlements_public_reference_key" ON "tontine_reduced_payout_settlements"("public_reference");
CREATE UNIQUE INDEX "tontine_reduced_payout_settlements_preparation_id_key" ON "tontine_reduced_payout_settlements"("preparation_id");
CREATE UNIQUE INDEX "tontine_reduced_payout_settlements_round_id_key" ON "tontine_reduced_payout_settlements"("round_id");
CREATE UNIQUE INDEX "tontine_reduced_payout_settlements_ledger_transaction_id_key" ON "tontine_reduced_payout_settlements"("ledger_transaction_id");
CREATE INDEX "tontine_reduced_payout_settlements_paid_at_idx" ON "tontine_reduced_payout_settlements"("paid_at");
ALTER TABLE "tontine_reduced_payout_settlements" ADD CONSTRAINT "tontine_reduced_settlement_preparation_fkey" FOREIGN KEY("preparation_id") REFERENCES "tontine_reduced_payout_preparations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_reduced_payout_settlements" ADD CONSTRAINT "tontine_reduced_settlement_round_fkey" FOREIGN KEY("round_id") REFERENCES "tontine_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_reduced_payout_settlements" ADD CONSTRAINT "tontine_reduced_settlement_ledger_fkey" FOREIGN KEY("ledger_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_reduced_payout_settlements" ADD CONSTRAINT "tontine_reduced_settlement_executor_fkey" FOREIGN KEY("executed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "verify_tontine_reduced_settlement_evidence"(payment "tontine_reduced_payout_settlements", committing BOOLEAN) RETURNS VOID AS $$
DECLARE prep RECORD; consent RECORD; source RECORD; context RECORD; posting RECORD; prior RECORD; amounts JSONB;
BEGIN
  SELECT * INTO source FROM "tontine_rounds" WHERE "id"=payment."round_id" FOR UPDATE;
  SELECT * INTO prep FROM "tontine_reduced_payout_preparations" WHERE "id"=payment."preparation_id";
  SELECT * INTO consent FROM "tontine_decisions" WHERE "id"=prep."decision_id";
  SELECT * INTO context FROM "tontines" WHERE "id"=source."tontine_id";
  SELECT * INTO posting FROM "ledger_transactions" WHERE "id"=payment."ledger_transaction_id";
  IF prep."status" IS DISTINCT FROM 'APPROVED' OR prep."round_id" IS DISTINCT FROM source."id"
    OR prep."snapshot_hash" IS DISTINCT FROM payment."preparation_snapshot_hash"
    OR prep."compliance_reviewer_id" IS NULL OR prep."fraud_reviewer_id" IS NULL
    OR payment."executed_by_user_id" IN (prep."prepared_by_user_id",prep."compliance_reviewer_id",prep."fraud_reviewer_id")
    OR prep."snapshot"->'excludedUserIds' ? payment."executed_by_user_id"::TEXT
    OR consent."type" IS DISTINCT FROM 'REFUND_ROUND_REPLAN' OR consent."payload"->>'mode' IS DISTINCT FROM 'REDUCED_PAYOUT'
    OR consent."payload" IS DISTINCT FROM prep."snapshot"->'plan'
    OR consent."tontine_id" IS DISTINCT FROM source."tontine_id"
    OR (committing AND consent."status" IS DISTINCT FROM 'EXECUTED')
    OR (NOT committing AND consent."status" IS DISTINCT FROM 'APPROVED')
    OR source."payout_status"::TEXT IS DISTINCT FROM 'PAID'
    OR source."expected_gross_amount" IS DISTINCT FROM (consent."payload"->>'originalGross')::BIGINT
    OR source."confirmed_gross_amount" IS DISTINCT FROM source."expected_gross_amount"
    OR source."due_at" IS DISTINCT FROM (consent."payload"->>'previousDueAt')::TIMESTAMPTZ
    OR context."country_code" IS DISTINCT FROM consent."payload"->>'countryCode'
    OR context."currency_code" IS DISTINCT FROM consent."payload"->>'currencyCode'
    OR context."environment" IS DISTINCT FROM consent."payload"->>'environment'
    OR payment."paid_at">clock_timestamp() OR payment."paid_at"<source."due_at" THEN
    RAISE EXCEPTION 'Reduced payment requires approved independent proof, paid round and consumed consent' USING ERRCODE='23514';
  END IF;
  SELECT * INTO prior FROM "tontine_payouts" WHERE "round_id"=source."id";
  IF prior."id" IS NOT NULL THEN
    IF prep."snapshot"->'originalPayout'->>'publicReference' IS DISTINCT FROM prior."public_reference"
      OR prep."snapshot"->'originalPayout'->>'snapshotHash' IS DISTINCT FROM prior."snapshot_hash"::TEXT
      OR prep."snapshot"->'originalPayout'->>'status' IS DISTINCT FROM prior."status"::TEXT
      OR prior."status"::TEXT IN ('PAID','PROCESSING','PARTIALLY_PAID','REVERSED') THEN
      RAISE EXCEPTION 'Reduced payment cannot pay an already distributed round' USING ERRCODE='23514';
    END IF;
  ELSIF prep."snapshot"->'originalPayout' IS DISTINCT FROM 'null'::JSONB THEN
    RAISE EXCEPTION 'Original payout evidence changed' USING ERRCODE='23514';
  END IF;
  IF posting."status" IS DISTINCT FROM 'POSTED' OR posting."type" IS DISTINCT FROM 'TONTINE_PAYOUT'
    OR posting."business_reference" IS DISTINCT FROM payment."public_reference"
    OR posting."created_by_user_id" IS DISTINCT FROM payment."executed_by_user_id"
    OR posting."country_code" IS DISTINCT FROM context."country_code"
    OR posting."currency_code" IS DISTINCT FROM context."currency_code"
    OR posting."environment" IS DISTINCT FROM context."environment"
    OR posting."effective_at" IS DISTINCT FROM payment."paid_at" THEN
    RAISE EXCEPTION 'Reduced payment Ledger posting is invalid' USING ERRCODE='23514';
  END IF;
  amounts := prep."snapshot"->'payout'->'amounts';
  IF context."collection_ledger_account_id" IS NULL OR NOT EXISTS (SELECT 1 FROM "ledger_accounts" a
    WHERE a."id"=context."collection_ledger_account_id" AND a."owner_type"='TECHNICAL'
      AND a."owner_id"=context."id"::TEXT AND a."subtype"='TONTINE_COLLECTION'
      AND a."currency_code"=context."currency_code" AND a."country_code"=context."country_code" AND a."environment"=context."environment") THEN
    RAISE EXCEPTION 'Reduced collection context is invalid' USING ERRCODE='23514';
  END IF;
  IF EXISTS (SELECT 1 FROM "ledger_entries" e WHERE e."transaction_id"=payment."ledger_transaction_id"
    AND (e."status" IS DISTINCT FROM 'POSTED' OR e."currency_code" IS DISTINCT FROM context."currency_code")) THEN
    RAISE EXCEPTION 'Reduced payment Ledger entries are invalid' USING ERRCODE='23514';
  END IF;
  IF EXISTS (
    WITH expected(account_id,direction,amount) AS (
      SELECT context."collection_ledger_account_id",'DEBIT'::TEXT,(amounts->>'gross')::BIGINT
      UNION ALL SELECT (a->>'accountId')::UUID,'CREDIT',(a->>'amount')::BIGINT FROM jsonb_array_elements(amounts->'allocations') a
      UNION ALL SELECT (prep."snapshot"->'payout'->>'feeAccountId')::UUID,'CREDIT',(amounts->>'fee')::BIGINT-(amounts->>'commission')::BIGINT
        WHERE (amounts->>'fee')::BIGINT>(amounts->>'commission')::BIGINT
      UNION ALL SELECT (prep."snapshot"->'payout'->>'commissionAccountId')::UUID,'CREDIT',(amounts->>'commission')::BIGINT WHERE (amounts->>'commission')::BIGINT>0
      UNION ALL SELECT (prep."snapshot"->'payout'->>'taxAccountId')::UUID,'CREDIT',(amounts->>'tax')::BIGINT WHERE (amounts->>'tax')::BIGINT>0
    ), actual AS (SELECT e."account_id",e."direction"::TEXT,e."amount" FROM "ledger_entries" e WHERE e."transaction_id"=payment."ledger_transaction_id")
    SELECT 1 FROM ((SELECT * FROM expected EXCEPT ALL SELECT * FROM actual) UNION ALL
      (SELECT * FROM actual EXCEPT ALL SELECT * FROM expected)) differences
  ) THEN RAISE EXCEPTION 'Reduced payment Ledger entries are invalid' USING ERRCODE='23514'; END IF;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "protect_tontine_reduced_settlement"() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Reduced payment history is immutable' USING ERRCODE='23514'; END IF;
  PERFORM "verify_tontine_reduced_settlement_evidence"(NEW,false);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_reduced_settlement_guard" BEFORE INSERT OR UPDATE OR DELETE ON "tontine_reduced_payout_settlements"
  FOR EACH ROW EXECUTE FUNCTION "protect_tontine_reduced_settlement"();
CREATE FUNCTION "verify_tontine_reduced_settlement_commit"() RETURNS TRIGGER AS $$
BEGIN
  PERFORM "verify_tontine_reduced_settlement_evidence"(NEW,true);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "tontine_reduced_settlement_commit" AFTER INSERT ON "tontine_reduced_payout_settlements"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_tontine_reduced_settlement_commit"();

-- Lock the same round as the revised path, without rewriting historical payouts.
CREATE FUNCTION "protect_tontine_original_after_reduced"() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF EXISTS (SELECT 1 FROM "tontine_reduced_payout_preparations" p WHERE p."round_id"=OLD."round_id") THEN
      RAISE EXCEPTION 'Original payout history is frozen after reduced preparation' USING ERRCODE='23514';
    END IF;
    RETURN OLD;
  END IF;
  PERFORM 1 FROM "tontine_rounds" WHERE "id"=NEW."round_id" FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "tontine_reduced_payout_settlements" s WHERE s."round_id"=NEW."round_id") THEN
    RAISE EXCEPTION 'Original payout history is frozen after reduced settlement' USING ERRCODE='23514';
  END IF;
  IF NEW."status"::TEXT IN ('PROCESSING','PAID') THEN
    IF EXISTS (SELECT 1 FROM "tontine_reduced_payout_preparations" p
      WHERE p."round_id"=NEW."round_id" AND p."status"='APPROVED') THEN
      RAISE EXCEPTION 'Original payout is frozen by its approved reduced revision' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_original_reduced_guard" BEFORE INSERT OR UPDATE OR DELETE ON "tontine_payouts"
  FOR EACH ROW EXECUTE FUNCTION "protect_tontine_original_after_reduced"();

CREATE FUNCTION "protect_tontine_reduced_paid_round"() RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "tontine_reduced_payout_settlements" s WHERE s."round_id"=OLD."id") AND
    (NEW."due_at" IS DISTINCT FROM OLD."due_at" OR NEW."grace_ends_at" IS DISTINCT FROM OLD."grace_ends_at"
      OR NEW."expected_gross_amount" IS DISTINCT FROM OLD."expected_gross_amount" OR NEW."confirmed_gross_amount" IS DISTINCT FROM OLD."confirmed_gross_amount"
      OR NEW."payout_status" IS DISTINCT FROM OLD."payout_status" OR NEW."tontine_id" IS DISTINCT FROM OLD."tontine_id" OR NEW."round_number" IS DISTINCT FROM OLD."round_number") THEN
    RAISE EXCEPTION 'Reduced paid round history is immutable' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_reduced_paid_round_guard" BEFORE UPDATE ON "tontine_rounds"
  FOR EACH ROW EXECUTE FUNCTION "protect_tontine_reduced_paid_round"();

CREATE FUNCTION "verify_tontine_reduced_round_commit"() RETURNS TRIGGER AS $$
DECLARE payment "tontine_reduced_payout_settlements";
BEGIN
  IF EXISTS (SELECT 1 FROM "tontine_reduced_payout_preparations" p WHERE p."round_id"=NEW."id" AND p."status"='APPROVED')
    AND EXISTS (SELECT 1 FROM "tontine_rounds" r WHERE r."id"=NEW."id" AND r."payout_status"::TEXT IN ('PROCESSING','PAID')) THEN
    SELECT * INTO payment FROM "tontine_reduced_payout_settlements" WHERE "round_id"=NEW."id";
    IF payment."id" IS NULL THEN RAISE EXCEPTION 'Reduced round requires its payment in the same commit' USING ERRCODE='23514'; END IF;
    PERFORM "verify_tontine_reduced_settlement_evidence"(payment,true);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "tontine_reduced_round_commit" AFTER UPDATE ON "tontine_rounds"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_tontine_reduced_round_commit"();

-- Extend the existing proof-bound execution guard; all previous history protections remain.
DO $$
DECLARE original TEXT; marker TEXT := 'IF OLD."status"=''APPROVED'' AND NEW."status"=''EXECUTED'' THEN'; replacement TEXT;
BEGIN
  original := pg_get_functiondef('public.protect_tontine_round_replan()'::regprocedure);
  IF strpos(original,marker)=0 THEN RAISE EXCEPTION 'Unexpected round replan execution guard version'; END IF;
  replacement := $guard$
    IF OLD."status"='APPROVED' AND NEW."status"='EXECUTED' AND OLD."payload"->>'mode'='REDUCED_PAYOUT' THEN
      IF NOT EXISTS (SELECT 1 FROM "tontine_reduced_payout_settlements" s
        JOIN "tontine_reduced_payout_preparations" p ON p."id"=s."preparation_id"
        JOIN "tontine_rounds" r ON r."id"=s."round_id"
        WHERE p."decision_id"=OLD."id" AND p."status"='APPROVED' AND r."payout_status"::TEXT='PAID'
          AND p."snapshot_hash"=s."preparation_snapshot_hash" AND p."snapshot"->'plan' IS NOT DISTINCT FROM OLD."payload") THEN
        RAISE EXCEPTION 'Round replan execution requires a confirmed reduced payment proof' USING ERRCODE='23514';
      END IF;
      IF (to_jsonb(NEW)-'status'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'updated_at') THEN
        RAISE EXCEPTION 'Round replan execution cannot change historical evidence' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END IF;
    IF OLD."status"='APPROVED' AND NEW."status"='EXECUTED' THEN
  $guard$;
  EXECUTE replace(original,marker,replacement);
END;
$$;
