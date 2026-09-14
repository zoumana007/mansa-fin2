ALTER TABLE "client_budgets" ADD COLUMN "wallet_id" UUID;

ALTER TABLE "client_budgets"
  ADD CONSTRAINT "client_budgets_wallet_id_fkey"
  FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "client_budgets_owner_user_id_wallet_id_status_idx"
  ON "client_budgets"("owner_user_id", "wallet_id", "status");
