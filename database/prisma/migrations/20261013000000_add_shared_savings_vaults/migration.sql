ALTER TYPE "ClientSavingsVaultVisibility" ADD VALUE 'SHARED';
ALTER TYPE "ClientSavingsVaultWithdrawalPolicy" ADD VALUE 'OWNER_APPROVAL';

CREATE TYPE "ClientSavingsVaultParticipantRole" AS ENUM ('CONTRIBUTOR', 'VIEWER');
CREATE TYPE "ClientSavingsVaultParticipantStatus" AS ENUM ('ACTIVE', 'REMOVED');
CREATE TYPE "ClientSavingsVaultWithdrawalRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXECUTED', 'CANCELLED');

CREATE TABLE "client_savings_vault_participants" (
  "id" UUID NOT NULL,
  "vault_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role" "ClientSavingsVaultParticipantRole" NOT NULL DEFAULT 'CONTRIBUTOR',
  "status" "ClientSavingsVaultParticipantStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_savings_vault_participants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_savings_vault_participants_vault_id_fkey" FOREIGN KEY ("vault_id") REFERENCES "client_savings_vaults"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_savings_vault_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "client_savings_vault_participants_vault_id_user_id_key" ON "client_savings_vault_participants"("vault_id", "user_id");
CREATE INDEX "client_savings_vault_participants_user_id_status_created_at_idx" ON "client_savings_vault_participants"("user_id", "status", "created_at");

CREATE TABLE "client_savings_vault_withdrawal_requests" (
  "id" UUID NOT NULL,
  "vault_id" UUID NOT NULL,
  "requester_user_id" UUID NOT NULL,
  "destination_wallet_id" UUID NOT NULL,
  "amount" BIGINT NOT NULL,
  "status" "ClientSavingsVaultWithdrawalRequestStatus" NOT NULL DEFAULT 'PENDING',
  "decision_reason" VARCHAR(280),
  "ledger_transaction_id" UUID,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "decided_at" TIMESTAMPTZ(6),
  "executed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_savings_vault_withdrawal_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_savings_vault_withdrawal_requests_vault_id_fkey" FOREIGN KEY ("vault_id") REFERENCES "client_savings_vaults"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_savings_vault_withdrawal_requests_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "client_savings_vault_withdrawal_requests_ledger_transaction_id_key" ON "client_savings_vault_withdrawal_requests"("ledger_transaction_id");
CREATE UNIQUE INDEX "client_savings_vault_withdrawal_requests_vault_id_requester_user_id_idempotency_key_key" ON "client_savings_vault_withdrawal_requests"("vault_id", "requester_user_id", "idempotency_key");
CREATE INDEX "client_savings_vault_withdrawal_requests_vault_id_status_created_at_idx" ON "client_savings_vault_withdrawal_requests"("vault_id", "status", "created_at");
CREATE INDEX "client_savings_vault_withdrawal_requests_requester_user_id_status_created_at_idx" ON "client_savings_vault_withdrawal_requests"("requester_user_id", "status", "created_at");
