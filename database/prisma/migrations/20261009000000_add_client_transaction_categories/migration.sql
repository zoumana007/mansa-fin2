CREATE TYPE "ClientTransactionCategorySource" AS ENUM ('USER', 'SYSTEM_SUGGESTION');
CREATE TABLE "client_transaction_categories" (
  "id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "category" VARCHAR(80) NOT NULL,
  "source" "ClientTransactionCategorySource" NOT NULL DEFAULT 'USER',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_transaction_categories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_transaction_categories_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_transaction_categories_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "client_transaction_categories_owner_user_id_transaction_id_key" ON "client_transaction_categories"("owner_user_id", "transaction_id");
CREATE INDEX "client_transaction_categories_owner_user_id_category_created_at_idx" ON "client_transaction_categories"("owner_user_id", "category", "created_at");
