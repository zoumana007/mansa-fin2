CREATE TABLE "user_transaction_notes" (
  "id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "body" VARCHAR(1000) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "user_transaction_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_transaction_notes_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "user_transaction_notes_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "user_transaction_notes_owner_user_id_transaction_id_key" ON "user_transaction_notes"("owner_user_id", "transaction_id");
CREATE INDEX "user_transaction_notes_owner_user_id_updated_at_idx" ON "user_transaction_notes"("owner_user_id", "updated_at");
