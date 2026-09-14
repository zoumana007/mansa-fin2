CREATE TYPE "ClientSavingsVaultStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');
CREATE TYPE "ClientSavingsVaultVisibility" AS ENUM ('PRIVATE');
CREATE TYPE "ClientSavingsVaultWithdrawalPolicy" AS ENUM ('FREE');

CREATE TABLE "client_savings_vaults" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "wallet_id" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "image_url" VARCHAR(500),
    "target_amount" BIGINT,
    "target_date" TIMESTAMPTZ(6),
    "idempotency_key" VARCHAR(100) NOT NULL,
    "request_hash" CHAR(64) NOT NULL,
    "visibility" "ClientSavingsVaultVisibility" NOT NULL DEFAULT 'PRIVATE',
    "withdrawal_policy" "ClientSavingsVaultWithdrawalPolicy" NOT NULL DEFAULT 'FREE',
    "status" "ClientSavingsVaultStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "client_savings_vaults_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "client_savings_vaults_wallet_id_key" ON "client_savings_vaults"("wallet_id");
CREATE UNIQUE INDEX "client_savings_vaults_owner_user_id_idempotency_key_key" ON "client_savings_vaults"("owner_user_id", "idempotency_key");
CREATE INDEX "client_savings_vaults_owner_user_id_status_created_at_idx" ON "client_savings_vaults"("owner_user_id", "status", "created_at");

ALTER TABLE "client_savings_vaults"
  ADD CONSTRAINT "client_savings_vaults_owner_user_id_fkey"
  FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_savings_vaults"
  ADD CONSTRAINT "client_savings_vaults_wallet_id_fkey"
  FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
