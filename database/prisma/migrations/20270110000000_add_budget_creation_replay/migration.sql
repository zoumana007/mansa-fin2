-- Nullable metadata preserves historical budgets and older Client versions.
ALTER TABLE "client_budgets"
  ADD COLUMN "idempotency_key" VARCHAR(100),
  ADD COLUMN "request_hash" VARCHAR(64),
  ADD CONSTRAINT "client_budget_replay_metadata_check" CHECK (
    ("idempotency_key" IS NULL AND "request_hash" IS NULL) OR
    ("idempotency_key" IS NOT NULL AND length("idempotency_key") BETWEEN 8 AND 100
      AND "request_hash" IS NOT NULL AND "request_hash" ~ '^[a-f0-9]{64}$')
  );
CREATE UNIQUE INDEX "client_budgets_owner_user_id_idempotency_key_key"
  ON "client_budgets"("owner_user_id", "idempotency_key");

CREATE FUNCTION preserve_client_budget_replay_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."owner_user_id" IS DISTINCT FROM OLD."owner_user_id"
    OR NEW."idempotency_key" IS DISTINCT FROM OLD."idempotency_key"
    OR NEW."request_hash" IS DISTINCT FROM OLD."request_hash" THEN
    RAISE EXCEPTION 'Budget replay identity is immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "client_budget_replay_identity_immutable"
  BEFORE UPDATE ON "client_budgets"
  FOR EACH ROW EXECUTE FUNCTION preserve_client_budget_replay_identity();
