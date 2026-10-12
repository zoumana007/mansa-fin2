-- Dedicated critical permission, registered but never granted automatically.
INSERT INTO "permissions" ("id","code","description","critical")
  VALUES ('49a60190-d570-4fa9-977b-39d4f75ee853','tontine.round.replan.apply','Apply a collectively approved Tontine round deferral after new independent reviews',true)
  ON CONFLICT ("code") DO UPDATE SET "critical"=true;

CREATE TABLE "tontine_deferred_round_applications" (
  "id" UUID NOT NULL PRIMARY KEY, "public_reference" VARCHAR(50) NOT NULL,
  "decision_id" UUID NOT NULL, "round_id" UUID NOT NULL, "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING_REVIEW',
  "snapshot" JSONB NOT NULL, "snapshot_hash" CHAR(64) NOT NULL,
  "prepared_by_user_id" UUID NOT NULL, "compliance_reviewer_id" UUID, "fraud_reviewer_id" UUID,
  "applied_by_user_id" UUID, "applied_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_deferred_status" CHECK ("status" IN ('PENDING_REVIEW','APPROVED','REJECTED','APPLIED')),
  CONSTRAINT "tontine_deferred_hash" CHECK ("snapshot_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "tontine_deferred_review_order" CHECK ("fraud_reviewer_id" IS NULL OR "compliance_reviewer_id" IS NOT NULL),
  CONSTRAINT "tontine_deferred_independence" CHECK (
    ("compliance_reviewer_id" IS NULL OR "compliance_reviewer_id" <> "prepared_by_user_id") AND
    ("fraud_reviewer_id" IS NULL OR "fraud_reviewer_id" <> "prepared_by_user_id") AND
    ("compliance_reviewer_id" IS NULL OR "fraud_reviewer_id" IS NULL OR "compliance_reviewer_id" <> "fraud_reviewer_id") AND
    ("applied_by_user_id" IS NULL OR ("applied_by_user_id" <> "prepared_by_user_id" AND "applied_by_user_id" <> "compliance_reviewer_id" AND "applied_by_user_id" <> "fraud_reviewer_id"))
  ),
  CONSTRAINT "tontine_deferred_approval" CHECK ("status" NOT IN ('APPROVED','APPLIED') OR ("compliance_reviewer_id" IS NOT NULL AND "fraud_reviewer_id" IS NOT NULL)),
  CONSTRAINT "tontine_deferred_applied" CHECK (
    ("status" = 'APPLIED' AND "applied_by_user_id" IS NOT NULL AND "applied_at" IS NOT NULL) OR
    ("status" <> 'APPLIED' AND "applied_by_user_id" IS NULL AND "applied_at" IS NULL)
  )
);
CREATE UNIQUE INDEX "tontine_deferred_round_applications_public_reference_key" ON "tontine_deferred_round_applications"("public_reference");
CREATE UNIQUE INDEX "tontine_deferred_round_applications_decision_id_key" ON "tontine_deferred_round_applications"("decision_id");
CREATE INDEX "tontine_deferred_round_applications_round_id_created_at_idx" ON "tontine_deferred_round_applications"("round_id","created_at");
ALTER TABLE "tontine_deferred_round_applications" ADD CONSTRAINT "tontine_deferred_decision_fkey" FOREIGN KEY("decision_id") REFERENCES "tontine_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_deferred_round_applications" ADD CONSTRAINT "tontine_deferred_round_fkey" FOREIGN KEY("round_id") REFERENCES "tontine_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_deferred_round_applications" ADD CONSTRAINT "tontine_deferred_preparer_fkey" FOREIGN KEY("prepared_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_deferred_round_applications" ADD CONSTRAINT "tontine_deferred_compliance_fkey" FOREIGN KEY("compliance_reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_deferred_round_applications" ADD CONSTRAINT "tontine_deferred_fraud_fkey" FOREIGN KEY("fraud_reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_deferred_round_applications" ADD CONSTRAINT "tontine_deferred_applier_fkey" FOREIGN KEY("applied_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "protect_tontine_deferred_application"() RETURNS TRIGGER AS $$
DECLARE consent RECORD; source RECORD; reviewer UUID; before_due TIMESTAMPTZ; after_due TIMESTAMPTZ;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Deferred application history cannot be deleted' USING ERRCODE='23514'; END IF;
  IF TG_OP = 'INSERT' AND NEW."status" <> 'PENDING_REVIEW' THEN RAISE EXCEPTION 'Deferred application starts with new reviews' USING ERRCODE='23514'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW."snapshot" IS DISTINCT FROM OLD."snapshot" OR NEW."snapshot_hash" IS DISTINCT FROM OLD."snapshot_hash"
      OR NEW."decision_id" IS DISTINCT FROM OLD."decision_id" OR NEW."round_id" IS DISTINCT FROM OLD."round_id"
      OR NEW."prepared_by_user_id" IS DISTINCT FROM OLD."prepared_by_user_id" OR NEW."public_reference" IS DISTINCT FROM OLD."public_reference"
      OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
      RAISE EXCEPTION 'Deferred application evidence is immutable' USING ERRCODE='23514';
    END IF;
    IF OLD."status" IN ('REJECTED','APPLIED') AND NEW IS DISTINCT FROM OLD THEN
      RAISE EXCEPTION 'Final deferred applications are immutable' USING ERRCODE='23514';
    END IF;
    IF (OLD."compliance_reviewer_id" IS NOT NULL AND NEW."compliance_reviewer_id" IS DISTINCT FROM OLD."compliance_reviewer_id")
      OR (OLD."fraud_reviewer_id" IS NOT NULL AND NEW."fraud_reviewer_id" IS DISTINCT FROM OLD."fraud_reviewer_id") THEN
      RAISE EXCEPTION 'Deferred reviewers cannot be replaced' USING ERRCODE='23514';
    END IF;
    IF (OLD."status"='APPROVED' AND NEW."status" NOT IN ('APPROVED','APPLIED'))
      OR (NEW."status"='APPLIED' AND OLD."status"<>'APPROVED') THEN
      RAISE EXCEPTION 'Invalid deferred application transition' USING ERRCODE='23514';
    END IF;
  END IF;
  SELECT * INTO consent FROM "tontine_decisions" WHERE "id"=NEW."decision_id";
  SELECT * INTO source FROM "tontine_rounds" WHERE "id"=NEW."round_id";
  IF consent."type" IS DISTINCT FROM 'REFUND_ROUND_REPLAN' OR consent."status" IS DISTINCT FROM 'APPROVED'
    OR consent."payload"->>'mode' IS DISTINCT FROM 'DEFER' OR consent."tontine_id" IS DISTINCT FROM source."tontine_id"
    OR NEW."snapshot"->>'operation' IS DISTINCT FROM 'DEFER_ONLY' OR NEW."snapshot"->>'version' IS DISTINCT FROM '1'
    OR NEW."snapshot"->>'decisionReference' IS DISTINCT FROM consent."public_reference"
    OR NEW."snapshot"->>'decisionSnapshotHash' IS DISTINCT FROM consent."payload"->>'snapshotHash'
    OR NEW."snapshot"->>'evidenceHash' IS DISTINCT FROM consent."payload"->>'evidenceHash'
    OR NEW."snapshot"->>'roundNumber' IS DISTINCT FROM source."round_number"::TEXT
    OR NEW."snapshot"->>'newDueAt' IS DISTINCT FROM consent."payload"->>'newDueAt'
    OR NEW."snapshot"->>'previousDueAt' IS DISTINCT FROM consent."payload"->>'previousDueAt'
    OR NEW."snapshot"->>'originalGross' IS DISTINCT FROM consent."payload"->>'originalGross'
    OR NEW."snapshot"->>'remainingGross' IS DISTINCT FROM consent."payload"->>'remainingGross'
    OR NEW."snapshot"->>'refundedPrincipal' IS DISTINCT FROM consent."payload"->>'refundedPrincipal'
    OR NEW."snapshot"->>'countryCode' IS DISTINCT FROM consent."payload"->>'countryCode'
    OR NEW."snapshot"->>'currencyCode' IS DISTINCT FROM consent."payload"->>'currencyCode'
    OR NEW."snapshot"->>'environment' IS DISTINCT FROM consent."payload"->>'environment' THEN
    RAISE EXCEPTION 'Deferred application requires its approved consent' USING ERRCODE='23514';
  END IF;
  before_due := (NEW."snapshot"->>'previousDueAt')::TIMESTAMPTZ;
  after_due := (NEW."snapshot"->>'newDueAt')::TIMESTAMPTZ;
  IF before_due IS NULL OR after_due IS NULL OR after_due<=before_due OR after_due<=clock_timestamp() THEN
    RAISE EXCEPTION 'Deferred date must remain in the future' USING ERRCODE='23514';
  END IF;
  IF EXISTS (SELECT 1 FROM "tontine_rounds" r WHERE r."tontine_id"=source."tontine_id" AND
    ((r."round_number"=source."round_number"-1 AND r."due_at">=after_due) OR
     (r."round_number"=source."round_number"+1 AND r."due_at"<=after_due))) THEN
    RAISE EXCEPTION 'Deferred date must preserve round chronology' USING ERRCODE='23514';
  END IF;
  IF (NEW."snapshot"->>'previousGraceEndsAt') IS NULL THEN
    IF (NEW."snapshot"->>'newGraceEndsAt') IS NOT NULL THEN
      RAISE EXCEPTION 'Deferred grace period must be preserved' USING ERRCODE='23514';
    END IF;
  ELSE
    IF (NEW."snapshot"->>'newGraceEndsAt') IS NULL
      OR (NEW."snapshot"->>'previousGraceEndsAt')::TIMESTAMPTZ < before_due
      OR (NEW."snapshot"->>'newGraceEndsAt')::TIMESTAMPTZ - after_due IS DISTINCT FROM (NEW."snapshot"->>'previousGraceEndsAt')::TIMESTAMPTZ - before_due THEN
      RAISE EXCEPTION 'Deferred grace period must be preserved' USING ERRCODE='23514';
    END IF;
  END IF;
  IF COALESCE(jsonb_typeof(NEW."snapshot"->'excludedUserIds'),'') <> 'array'
    OR NOT (NEW."snapshot"->'excludedUserIds' ? consent."proposed_by_user_id"::TEXT) THEN
    RAISE EXCEPTION 'Deferred operator exclusion evidence is required' USING ERRCODE='23514';
  END IF;
  IF consent."quorum_rule"->'eligibleVoterUserIds' ? NEW."prepared_by_user_id"::TEXT THEN
    RAISE EXCEPTION 'Deferred preparer must be independent of the group' USING ERRCODE='23514';
  END IF;
  FOR reviewer IN SELECT x FROM unnest(ARRAY[NEW."compliance_reviewer_id",NEW."fraud_reviewer_id",NEW."applied_by_user_id"]) AS x LOOP
    IF reviewer IS NOT NULL AND ((NEW."snapshot"->'excludedUserIds' ? reviewer::TEXT) OR (consent."quorum_rule"->'eligibleVoterUserIds' ? reviewer::TEXT)) THEN
      RAISE EXCEPTION 'Deferred operators must be independent' USING ERRCODE='23514';
    END IF;
  END LOOP;
  IF NEW."status"='APPLIED' THEN
    IF source."due_at" IS DISTINCT FROM after_due OR source."grace_ends_at" IS DISTINCT FROM (NEW."snapshot"->>'newGraceEndsAt')::TIMESTAMPTZ
      OR source."payout_status"::TEXT IS DISTINCT FROM 'BLOCKED'
      OR source."expected_gross_amount" IS DISTINCT FROM (NEW."snapshot"->>'originalGross')::BIGINT
      OR source."confirmed_gross_amount" IS DISTINCT FROM (NEW."snapshot"->>'originalGross')::BIGINT THEN
      RAISE EXCEPTION 'Deferred application requires the actual blocked round change' USING ERRCODE='23514';
    END IF;
  ELSE
    IF source."due_at" IS DISTINCT FROM before_due OR source."grace_ends_at" IS DISTINCT FROM (NEW."snapshot"->>'previousGraceEndsAt')::TIMESTAMPTZ
      OR source."payout_status"::TEXT IS DISTINCT FROM NEW."snapshot"->>'originalPayoutStatus' THEN
      RAISE EXCEPTION 'Deferred source round changed' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_deferred_application_evidence" BEFORE INSERT OR UPDATE OR DELETE
  ON "tontine_deferred_round_applications" FOR EACH ROW EXECUTE FUNCTION "protect_tontine_deferred_application"();

-- The application and consent consumption must commit together, not merely in the right order.
CREATE FUNCTION "verify_tontine_deferred_commit"() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."status"='APPLIED' AND NOT EXISTS (
    SELECT 1 FROM "tontine_decisions" d JOIN "tontine_rounds" r ON r."id"=NEW."round_id"
      WHERE d."id"=NEW."decision_id" AND d."status"='EXECUTED'
      AND d."payload"->>'snapshotHash'=NEW."snapshot"->>'decisionSnapshotHash'
      AND r."due_at"=(NEW."snapshot"->>'newDueAt')::TIMESTAMPTZ
      AND r."grace_ends_at" IS NOT DISTINCT FROM (NEW."snapshot"->>'newGraceEndsAt')::TIMESTAMPTZ
      AND r."payout_status"::TEXT='BLOCKED'
  ) THEN RAISE EXCEPTION 'Deferred application must commit with its executed consent and blocked round' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "tontine_deferred_application_commit"
  AFTER INSERT OR UPDATE ON "tontine_deferred_round_applications"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_tontine_deferred_commit"();

-- Keep all existing consent immutability rules; add only a proof-bound APPROVED → EXECUTED transition.
DO $$
DECLARE original TEXT; marker TEXT := 'IF OLD."status" <> ''VOTING'' AND NEW IS DISTINCT FROM OLD THEN'; replacement TEXT;
BEGIN
  original := pg_get_functiondef('public.protect_tontine_round_replan()'::regprocedure);
  IF strpos(original,marker)=0 THEN RAISE EXCEPTION 'Unexpected round replan guard version'; END IF;
  replacement := $guard$
    IF OLD."status"='APPROVED' AND NEW."status"='EXECUTED' THEN
      IF NOT EXISTS (SELECT 1 FROM "tontine_deferred_round_applications" a
        WHERE a."decision_id"=OLD."id" AND a."status"='APPLIED'
        AND a."snapshot"->>'decisionSnapshotHash'=OLD."payload"->>'snapshotHash') THEN
        RAISE EXCEPTION 'Round replan execution requires an applied deferred proof' USING ERRCODE='23514';
      END IF;
      IF (to_jsonb(NEW)-'status'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'updated_at') THEN
        RAISE EXCEPTION 'Round replan execution cannot change historical evidence' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END IF;
    IF OLD."status" <> 'VOTING' AND NEW IS DISTINCT FROM OLD THEN
  $guard$;
  EXECUTE replace(original,marker,replacement);
END;
$$;
