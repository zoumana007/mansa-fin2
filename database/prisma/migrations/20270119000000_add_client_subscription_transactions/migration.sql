CREATE TABLE "client_subscription_transactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "subscription_id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "client_subscription_transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_subscription_transactions_subscription_fkey" FOREIGN KEY ("subscription_id") REFERENCES "client_subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_subscription_transactions_owner_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_subscription_transactions_transaction_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_subscription_transactions_subscription_transaction_key" UNIQUE ("subscription_id", "transaction_id")
);
CREATE INDEX "client_subscription_transactions_owner_transaction_idx" ON "client_subscription_transactions"("owner_user_id", "transaction_id");
