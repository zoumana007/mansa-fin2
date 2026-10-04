ALTER TABLE "tontines" ADD COLUMN "collection_ledger_account_id" UUID;

CREATE UNIQUE INDEX "tontines_collection_ledger_account_id_key" ON "tontines"("collection_ledger_account_id");

ALTER TABLE "tontines" ADD CONSTRAINT "tontines_collection_ledger_account_id_fkey" FOREIGN KEY ("collection_ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
