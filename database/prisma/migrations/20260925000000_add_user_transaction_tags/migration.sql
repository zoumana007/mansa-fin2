CREATE TABLE "user_transaction_tags" (
  "id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "tag" VARCHAR(80) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_transaction_tags_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_transaction_tags_owner_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "user_transaction_tags_transaction_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "user_transaction_tags_owner_transaction_tag_key" ON "user_transaction_tags"("owner_user_id", "transaction_id", "tag");
CREATE INDEX "user_transaction_tags_owner_tag_idx" ON "user_transaction_tags"("owner_user_id", "tag");
