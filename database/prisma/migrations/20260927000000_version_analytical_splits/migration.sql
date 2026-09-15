CREATE TABLE "analytical_split_revisions" (
  "id" UUID PRIMARY KEY,
  "owner_user_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "currency_code" CHAR(3) NOT NULL,
  "allocations" JSONB NOT NULL CHECK (jsonb_typeof("allocations") = 'array'),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "analytical_split_revisions_owner_transaction_version_key"
  ON "analytical_split_revisions"("owner_user_id", "transaction_id", "version");

-- Preserve existing allocations as their first revision.
INSERT INTO "analytical_split_revisions" ("id", "owner_user_id", "transaction_id", "version", "currency_code", "allocations")
SELECT (array_agg("id" ORDER BY "id"))[1], "owner_user_id", "transaction_id", 1, MIN("currency_code"),
  jsonb_agg(jsonb_build_object('category', "category", 'amount', "amount"::text) ORDER BY "category")
FROM "client_transaction_category_splits"
GROUP BY "owner_user_id", "transaction_id";

CREATE FUNCTION reject_analytical_split_revision_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Analytical split revisions are immutable';
END;
$$;
CREATE TRIGGER analytical_split_revisions_immutable
BEFORE UPDATE OR DELETE ON "analytical_split_revisions"
FOR EACH ROW EXECUTE FUNCTION reject_analytical_split_revision_mutation();
