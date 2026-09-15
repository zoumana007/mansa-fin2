ALTER TABLE "expense_shares" ADD COLUMN "source_transaction_id" UUID;
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_source_transaction_id_fkey" FOREIGN KEY ("source_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "expense_shares_source_transaction_id_idx" ON "expense_shares"("source_transaction_id");
CREATE UNIQUE INDEX "expense_shares_creator_user_id_source_transaction_id_key" ON "expense_shares"("creator_user_id", "source_transaction_id");
