CREATE FUNCTION "protect_settled_tontine_refund_consent"() RETURNS TRIGGER AS $$
DECLARE
  target_decision_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'tontine_decisions' THEN
    target_decision_id := OLD."id";
  ELSIF TG_OP = 'INSERT' THEN
    target_decision_id := NEW."decision_id";
  ELSE
    target_decision_id := OLD."decision_id";
  END IF;
  IF EXISTS (SELECT 1 FROM "tontine_refund_settlements" WHERE "decision_id" = target_decision_id) THEN
    RAISE EXCEPTION 'Settled refund consent evidence is immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_TABLE_NAME = 'tontine_decision_votes' AND TG_OP = 'UPDATE' THEN
    IF EXISTS (SELECT 1 FROM "tontine_refund_settlements" WHERE "decision_id" = NEW."decision_id") THEN
      RAISE EXCEPTION 'Settled refund consent evidence is immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "tontine_settled_refund_decision_immutable" BEFORE UPDATE OR DELETE ON "tontine_decisions"
FOR EACH ROW EXECUTE FUNCTION "protect_settled_tontine_refund_consent"();
CREATE TRIGGER "tontine_settled_refund_vote_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "tontine_decision_votes"
FOR EACH ROW EXECUTE FUNCTION "protect_settled_tontine_refund_consent"();
