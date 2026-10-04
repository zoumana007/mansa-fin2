ALTER TABLE "tontine_contributions" ADD COLUMN "source_wallet_id" UUID;

CREATE INDEX "tontine_contributions_source_wallet_id_idx" ON "tontine_contributions"("source_wallet_id");

ALTER TABLE "tontine_contributions" ADD CONSTRAINT "tontine_contributions_source_wallet_id_fkey" FOREIGN KEY ("source_wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
