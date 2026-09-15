CREATE TABLE "client_transaction_category_splits" (
  "id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "category" VARCHAR(80) NOT NULL,
  "amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_transaction_category_splits_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_transaction_category_splits_owner_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_transaction_category_splits_transaction_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_transaction_category_splits_amount_positive" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "client_transaction_category_splits_owner_transaction_category_key" ON "client_transaction_category_splits"("owner_user_id", "transaction_id", "category");
CREATE INDEX "client_transaction_category_splits_owner_category_idx" ON "client_transaction_category_splits"("owner_user_id", "category");
