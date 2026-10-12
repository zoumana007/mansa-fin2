-- Additive evidence protection. Does not rewrite rounds, payouts, balances or historic decisions.
CREATE UNIQUE INDEX "tontine_round_replan_open_key" ON "tontine_decisions"
  ("tontine_id", ("payload"->>'roundNumber'))
  WHERE "type" = 'REFUND_ROUND_REPLAN' AND "status" IN ('VOTING', 'APPROVED');

CREATE FUNCTION "protect_tontine_round_replan"() RETURNS TRIGGER AS $$
DECLARE voters JSONB; voter TEXT; approvals INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."type" = 'REFUND_ROUND_REPLAN' THEN
      RAISE EXCEPTION 'Round replan history cannot be deleted' USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW."type" = 'REFUND_ROUND_REPLAN' OR OLD."type" = 'REFUND_ROUND_REPLAN') THEN
    IF NEW."type" IS DISTINCT FROM OLD."type" OR NEW."tontine_id" IS DISTINCT FROM OLD."tontine_id"
      OR NEW."public_reference" IS DISTINCT FROM OLD."public_reference"
      OR NEW."proposed_by_user_id" IS DISTINCT FROM OLD."proposed_by_user_id"
      OR NEW."payload" IS DISTINCT FROM OLD."payload" OR NEW."quorum_rule" IS DISTINCT FROM OLD."quorum_rule"
      OR NEW."expires_at" IS DISTINCT FROM OLD."expires_at" THEN
      RAISE EXCEPTION 'Round replan evidence is immutable' USING ERRCODE = '23514';
    END IF;
    IF OLD."status" <> 'VOTING' AND NEW IS DISTINCT FROM OLD THEN
      RAISE EXCEPTION 'Final round replans are immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."type" <> 'REFUND_ROUND_REPLAN' THEN RETURN NEW; END IF;
  IF (TG_OP = 'INSERT' AND NEW."status" <> 'VOTING') OR NEW."status" NOT IN ('VOTING','APPROVED','REJECTED','EXPIRED') THEN
    RAISE EXCEPTION 'Round replan is consent, not execution' USING ERRCODE = '23514';
  END IF;
  IF COALESCE(NEW."payload"->>'mode','') NOT IN ('DEFER','REDUCED_PAYOUT')
    OR COALESCE(NEW."payload"->>'version','') <> '1'
    OR COALESCE(NEW."payload"->>'roundNumber','') !~ '^[1-9][0-9]*$'
    OR COALESCE(NEW."payload"->>'snapshotHash','') !~ '^[a-f0-9]{64}$'
    OR COALESCE(NEW."payload"->>'evidenceHash','') !~ '^[a-f0-9]{64}$'
    OR COALESCE(NEW."payload"->>'originalGross','') !~ '^[1-9][0-9]{0,18}$'
    OR COALESCE(NEW."payload"->>'remainingGross','') !~ '^[1-9][0-9]{0,18}$'
    OR COALESCE(NEW."payload"->>'refundedPrincipal','') !~ '^[1-9][0-9]{0,18}$' THEN
    RAISE EXCEPTION 'Invalid round replan amounts or evidence' USING ERRCODE = '23514';
  END IF;
  IF (NEW."payload"->>'originalGross')::NUMERIC <> (NEW."payload"->>'remainingGross')::NUMERIC + (NEW."payload"->>'refundedPrincipal')::NUMERIC THEN
    RAISE EXCEPTION 'Round replan amounts do not reconcile' USING ERRCODE = '23514';
  END IF;
  voters := NEW."quorum_rule"->'eligibleVoterUserIds';
  IF COALESCE(NEW."quorum_rule"->>'mode','') <> 'UNANIMOUS_ACTIVE_MEMBERS' OR jsonb_typeof(voters) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid round replan electorate' USING ERRCODE = '23514';
  END IF;
  IF jsonb_array_length(voters) NOT BETWEEN 1 AND 10000
    OR (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(voters)) <> jsonb_array_length(voters)
    OR COALESCE(NEW."quorum_rule"->>'requiredApprovals','') <> jsonb_array_length(voters)::TEXT THEN
    RAISE EXCEPTION 'Invalid round replan electorate' USING ERRCODE = '23514';
  END IF;
  IF NEW."status" = 'APPROVED' THEN
    IF NEW."approved_at" IS NULL OR NEW."expires_at" <= clock_timestamp() THEN
      RAISE EXCEPTION 'Expired round replan cannot be approved' USING ERRCODE = '23514';
    END IF;
    SELECT count(*) INTO approvals FROM "tontine_decision_votes"
      WHERE "decision_id" = NEW."id";
    IF approvals <> jsonb_array_length(voters) THEN
      RAISE EXCEPTION 'Round replan requires all votes' USING ERRCODE = '23514';
    END IF;
    FOR voter IN SELECT jsonb_array_elements_text(voters) LOOP
      IF NOT EXISTS (SELECT 1 FROM "tontine_decision_votes" WHERE "decision_id" = NEW."id" AND "voter_user_id"::TEXT = voter AND "choice" = 'APPROVE') THEN
        RAISE EXCEPTION 'Round replan requires unanimous approval' USING ERRCODE = '23514';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_round_replan_evidence" BEFORE INSERT OR UPDATE OR DELETE
  ON "tontine_decisions" FOR EACH ROW EXECUTE FUNCTION "protect_tontine_round_replan"();

CREATE FUNCTION "protect_tontine_round_replan_vote"() RETURNS TRIGGER AS $$
DECLARE parent RECORD; decision_id UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN decision_id := OLD."decision_id"; ELSE decision_id := NEW."decision_id"; END IF;
  IF TG_OP = 'UPDATE' AND (NEW."decision_id" IS DISTINCT FROM OLD."decision_id" OR NEW."voter_user_id" IS DISTINCT FROM OLD."voter_user_id") THEN
    IF EXISTS (SELECT 1 FROM "tontine_decisions" WHERE "id" IN (OLD."decision_id", NEW."decision_id") AND "type" = 'REFUND_ROUND_REPLAN') THEN
      RAISE EXCEPTION 'Round replan voter identity is immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  SELECT * INTO parent FROM "tontine_decisions" WHERE "id" = decision_id FOR UPDATE;
  IF parent."type" = 'REFUND_ROUND_REPLAN' THEN
    IF parent."status" <> 'VOTING' OR parent."expires_at" <= clock_timestamp() THEN
      RAISE EXCEPTION 'Final or expired round replan votes are immutable' USING ERRCODE = '23514';
    END IF;
    IF TG_OP <> 'DELETE' AND (COALESCE(NEW."choice"::TEXT,'') NOT IN ('APPROVE','REJECT','ABSTAIN') OR
      NOT (parent."quorum_rule"->'eligibleVoterUserIds' ? NEW."voter_user_id"::TEXT)) THEN
      RAISE EXCEPTION 'Round replan voter is not eligible' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_round_replan_vote_evidence" BEFORE INSERT OR UPDATE OR DELETE
  ON "tontine_decision_votes" FOR EACH ROW EXECUTE FUNCTION "protect_tontine_round_replan_vote"();
