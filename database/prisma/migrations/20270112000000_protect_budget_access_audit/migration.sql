-- Existing generic audit storage is reused; no historical event is fabricated.
CREATE FUNCTION preserve_client_budget_access_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."target_type" = 'client_budget' THEN
    RAISE EXCEPTION 'Budget audit is immutable';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW."target_type" = 'client_budget' THEN
      RAISE EXCEPTION 'An existing audit cannot be reclassified as a budget audit';
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER "client_budget_access_audit_immutable"
  BEFORE UPDATE OR DELETE ON "access_audit"
  FOR EACH ROW EXECUTE FUNCTION preserve_client_budget_access_audit();
