CREATE TABLE "tontine_refund_settlements" (
  "id" UUID PRIMARY KEY,
  "public_reference" VARCHAR(50) NOT NULL UNIQUE,
  "instruction_id" UUID NOT NULL UNIQUE REFERENCES "tontine_refund_instructions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "decision_id" UUID NOT NULL UNIQUE REFERENCES "tontine_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reserve_account_id" UUID NOT NULL UNIQUE REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reservation_ledger_transaction_id" UUID NOT NULL UNIQUE REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "payment_ledger_transaction_id" UUID UNIQUE REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" VARCHAR(20) NOT NULL DEFAULT 'RESERVED' CHECK ("status" IN ('RESERVED','PAID')),
  "amount" BIGINT NOT NULL CHECK ("amount" > 0),
  "snapshot_hash" CHAR(64) NOT NULL,
  "reserved_by_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "paid_by_user_id" UUID REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paid_at" TIMESTAMPTZ(6),
  CONSTRAINT "tontine_refund_settlement_payment_state" CHECK (
    ("status" = 'RESERVED' AND "payment_ledger_transaction_id" IS NULL AND "paid_by_user_id" IS NULL AND "paid_at" IS NULL)
    OR ("status" = 'PAID' AND "payment_ledger_transaction_id" IS NOT NULL AND "paid_by_user_id" IS NOT NULL AND "paid_at" IS NOT NULL AND "paid_at" >= "created_at")
  )
);
CREATE INDEX "tontine_refund_settlements_status_created_at_idx" ON "tontine_refund_settlements"("status","created_at");

CREATE FUNCTION "protect_tontine_refund_settlement"() RETURNS TRIGGER AS $$
DECLARE
  instruction RECORD;
  original RECORD;
  consent RECORD;
  posting RECORD;
  source_account UUID;
  target_account UUID;
  expected_type TEXT;
  expected_reference TEXT;
  expected_parent UUID;
  expected_actor UUID;
  posting_id UUID;
  voters JSONB;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Refund settlement history cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' AND NEW."status" <> 'RESERVED' THEN
    RAISE EXCEPTION 'Refund settlement must start reserved' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD."status" <> 'RESERVED' OR NEW."status" <> 'PAID' THEN
      RAISE EXCEPTION 'Refund settlement transition is invalid' USING ERRCODE = '23514';
    END IF;
    IF (to_jsonb(NEW) - ARRAY['status','payment_ledger_transaction_id','paid_by_user_id','paid_at'])
      IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','payment_ledger_transaction_id','paid_by_user_id','paid_at']) THEN
      RAISE EXCEPTION 'Refund settlement evidence is immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  SELECT * INTO instruction FROM "tontine_refund_instructions" WHERE "id" = NEW."instruction_id";
  IF NOT FOUND OR instruction."status" <> 'APPROVED' OR instruction."amount" <> NEW."amount"
    OR instruction."snapshot_hash" <> NEW."snapshot_hash" THEN
    RAISE EXCEPTION 'Refund settlement instruction proof is invalid' USING ERRCODE = '23514';
  END IF;
  SELECT c."public_reference", c."ledger_transaction_id", w."ledger_account_id" AS wallet_account,
    t."collection_ledger_account_id", t."country_code", t."currency_code", t."environment", r."round_number"
    INTO original FROM "tontine_contributions" c JOIN "tontines" t ON t."id" = c."tontine_id"
    JOIN "tontine_rounds" r ON r."id" = c."round_id" JOIN "wallets" w ON w."id" = c."source_wallet_id"
    WHERE c."id" = instruction."contribution_id" AND c."tontine_id" = instruction."tontine_id"
      AND w."owner_user_id" = instruction."beneficiary_user_id";
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund settlement origin is invalid' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO consent FROM "tontine_decisions" WHERE "id" = NEW."decision_id";
  IF NOT FOUND OR consent."tontine_id" <> instruction."tontine_id" OR consent."type" <> 'REFUND_FUND_RELEASE'
    OR consent."status" <> 'APPROVED' OR consent."payload"->>'refundReference' IS DISTINCT FROM instruction."public_reference"
    OR consent."payload"->>'snapshotHash' IS DISTINCT FROM NEW."snapshot_hash"
    OR consent."payload"->>'amount' IS DISTINCT FROM NEW."amount"::TEXT
    OR consent."payload"->>'sourceRoundNumber' IS DISTINCT FROM original."round_number"::TEXT
    OR consent."payload"->>'countryCode' IS DISTINCT FROM original."country_code"::TEXT
    OR consent."payload"->>'currencyCode' IS DISTINCT FROM original."currency_code"::TEXT
    OR consent."payload"->>'environment' IS DISTINCT FROM original."environment"::TEXT THEN
    RAISE EXCEPTION 'Refund settlement consent proof is invalid' USING ERRCODE = '23514';
  END IF;
  voters := consent."quorum_rule"->'eligibleVoterUserIds';
  IF consent."quorum_rule"->>'mode' IS DISTINCT FROM 'UNANIMOUS_ACTIVE_MEMBERS' OR jsonb_typeof(voters) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Refund settlement consent electorate is invalid' USING ERRCODE = '23514';
  END IF;
  IF jsonb_array_length(voters) = 0 OR
    (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(voters)) <> jsonb_array_length(voters) OR
    consent."quorum_rule"->>'requiredApprovals' IS DISTINCT FROM jsonb_array_length(voters)::TEXT OR
    (SELECT count(*) FROM "tontine_decision_votes" WHERE "decision_id" = consent."id") <> jsonb_array_length(voters) OR
    (SELECT count(*) FROM "tontine_decision_votes" WHERE "decision_id" = consent."id" AND "choice" = 'APPROVE' AND voters ? "voter_user_id"::TEXT) <> jsonb_array_length(voters) THEN
    RAISE EXCEPTION 'Refund settlement lacks unanimous consent' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "ledger_accounts" WHERE "id" = NEW."reserve_account_id" AND "owner_type" = 'TECHNICAL'
    AND "owner_id" = NEW."instruction_id"::TEXT AND "type" = 'RESERVE' AND "subtype" = 'TONTINE_REFUND_RESERVE'
    AND "normal_balance" = 'CREDIT' AND "status" = 'ACTIVE' AND "country_code" = original."country_code"
    AND "currency_code" = original."currency_code" AND "environment" = original."environment") THEN
    RAISE EXCEPTION 'Refund settlement reserve account is invalid' USING ERRCODE = '23514';
  END IF;
  IF NEW."status" = 'RESERVED' THEN
    posting_id := NEW."reservation_ledger_transaction_id";
    source_account := original."collection_ledger_account_id";
    target_account := NEW."reserve_account_id";
    expected_type := 'TONTINE_REFUND_RESERVE';
    expected_reference := instruction."public_reference";
    expected_parent := original."ledger_transaction_id";
    expected_actor := NEW."reserved_by_user_id";
  ELSE
    posting_id := NEW."payment_ledger_transaction_id";
    source_account := NEW."reserve_account_id";
    target_account := original."wallet_account";
    expected_type := 'TONTINE_REFUND';
    expected_reference := original."public_reference";
    expected_parent := NEW."reservation_ledger_transaction_id";
    expected_actor := NEW."paid_by_user_id";
  END IF;
  IF expected_actor IN (instruction."maker_user_id", instruction."beneficiary_user_id", instruction."compliance_reviewer_id", instruction."fraud_reviewer_id") THEN
    RAISE EXCEPTION 'Refund settlement requires an independent operator' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO posting FROM "ledger_transactions" WHERE "id" = posting_id;
  IF NOT FOUND OR posting."status" <> 'POSTED' OR posting."type" <> expected_type
    OR posting."business_reference" IS DISTINCT FROM expected_reference OR posting."parent_id" IS DISTINCT FROM expected_parent
    OR posting."created_by_user_id" <> expected_actor OR posting."country_code" <> original."country_code"
    OR posting."currency_code" <> original."currency_code" OR posting."environment" <> original."environment" THEN
    RAISE EXCEPTION 'Refund settlement Ledger posting is invalid' USING ERRCODE = '23514';
  END IF;
  IF source_account IS NULL OR source_account = target_account OR
    (SELECT count(*) FROM "ledger_entries" WHERE "transaction_id" = posting_id) <> 2 OR
    (SELECT count(*) FROM "ledger_entries" WHERE "transaction_id" = posting_id AND "status" = 'POSTED' AND "amount" = NEW."amount" AND "currency_code" = original."currency_code"
      AND (("direction" = 'DEBIT' AND "account_id" = source_account) OR ("direction" = 'CREDIT' AND "account_id" = target_account))) <> 2 THEN
    RAISE EXCEPTION 'Refund settlement Ledger entries are invalid' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_refund_settlement_protected" BEFORE INSERT OR UPDATE OR DELETE ON "tontine_refund_settlements"
FOR EACH ROW EXECUTE FUNCTION "protect_tontine_refund_settlement"();
