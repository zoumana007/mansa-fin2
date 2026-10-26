-- No historical row is rewritten. ARCHIVED is terminal for every SQL writer.
CREATE FUNCTION preserve_client_budget_archival() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" = 'ARCHIVED' AND NEW."status" IS DISTINCT FROM OLD."status" THEN
    RAISE EXCEPTION 'An archived budget cannot be reopened';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "client_budget_archival_terminal"
  BEFORE UPDATE ON "client_budgets"
  FOR EACH ROW EXECUTE FUNCTION preserve_client_budget_archival();
