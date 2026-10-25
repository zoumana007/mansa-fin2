-- Preserve all existing rows and singleton semantics for every non-SAVINGS type.
-- Install the replacement protection before removing the former global index.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE "wallets" IN SHARE ROW EXCLUSIVE MODE;

CREATE UNIQUE INDEX "wallets_non_savings_owner_context_key"
  ON "wallets" ("owner_type", "owner_id", "type", "currency_code", "environment")
  WHERE "type" <> 'SAVINGS'::"WalletType";

CREATE INDEX "wallets_owner_context_idx"
  ON "wallets" ("owner_type", "owner_id", "type", "currency_code", "environment");

DROP INDEX "wallets_owner_type_owner_id_type_currency_code_environment_key";
COMMIT;
