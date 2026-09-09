ALTER TABLE "mansa_transfer_pricing_ledger_bindings" ADD COLUMN "tax_ledger_account_id" UUID;
ALTER TABLE "mansa_transfer_pricing_ledger_bindings" ADD COLUMN "commission_ledger_account_id" UUID;
ALTER TABLE "mansa_transfer_pricing_ledger_bindings" ADD CONSTRAINT "mansa_transfer_pricing_ledger_bindings_tax_ledger_account_id_fkey" FOREIGN KEY ("tax_ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "mansa_transfer_pricing_ledger_bindings" ADD CONSTRAINT "mansa_transfer_pricing_ledger_bindings_commission_ledger_account_id_fkey" FOREIGN KEY ("commission_ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
