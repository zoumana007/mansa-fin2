CREATE TABLE "user_transaction_annotation_audits" (
  "id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "annotation_id" UUID NOT NULL,
  "annotation_type" VARCHAR(20) NOT NULL,
  "action" VARCHAR(20) NOT NULL,
  "previous_value_hash" CHAR(64),
  "new_value_hash" CHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_transaction_annotation_audits_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_transaction_annotation_audits_type_check" CHECK ("annotation_type" IN ('NOTE', 'TAG')),
  CONSTRAINT "user_transaction_annotation_audits_action_check" CHECK ("action" IN ('CREATED', 'UPDATED', 'REMOVED')),
  CONSTRAINT "user_transaction_annotation_audits_value_check" CHECK (
    ("action" = 'CREATED' AND "previous_value_hash" IS NULL AND "new_value_hash" IS NOT NULL)
    OR ("action" = 'UPDATED' AND "previous_value_hash" IS NOT NULL AND "new_value_hash" IS NOT NULL)
    OR ("action" = 'REMOVED' AND "previous_value_hash" IS NOT NULL AND "new_value_hash" IS NULL)
  ),
  CONSTRAINT "user_transaction_annotation_audits_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "user_transaction_annotation_audits_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "user_transaction_annotation_audits_owner_user_id_created_at_idx"
  ON "user_transaction_annotation_audits"("owner_user_id", "created_at");
CREATE INDEX "user_transaction_annotation_audits_transaction_id_created_at_idx"
  ON "user_transaction_annotation_audits"("transaction_id", "created_at");
CREATE INDEX "user_transaction_annotation_audits_annotation_id_created_at_idx"
  ON "user_transaction_annotation_audits"("annotation_id", "created_at");

CREATE OR REPLACE FUNCTION prevent_user_transaction_annotation_audit_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'user transaction annotation audit records are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "user_transaction_annotation_audits_immutable_update"
BEFORE UPDATE ON "user_transaction_annotation_audits"
FOR EACH ROW EXECUTE FUNCTION prevent_user_transaction_annotation_audit_mutation();

CREATE TRIGGER "user_transaction_annotation_audits_immutable_delete"
BEFORE DELETE ON "user_transaction_annotation_audits"
FOR EACH ROW EXECUTE FUNCTION prevent_user_transaction_annotation_audit_mutation();
