CREATE TABLE "mansa_transfer_pricing_ledger_bindings" (
  "id" UUID NOT NULL,
  "operating_context_id" UUID NOT NULL,
  "fee_revenue_ledger_account_id" UUID NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "mansa_transfer_pricing_ledger_bindings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mansa_transfer_pricing_ledger_bindings_operating_context_id_key" UNIQUE ("operating_context_id"),
  CONSTRAINT "mansa_transfer_pricing_ledger_bindings_operating_context_id_fkey" FOREIGN KEY ("operating_context_id") REFERENCES "pay_operating_contexts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mansa_transfer_pricing_ledger_bindings_fee_revenue_ledger_account_id_fkey" FOREIGN KEY ("fee_revenue_ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mansa_transfer_pricing_ledger_bindings_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
