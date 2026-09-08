CREATE TYPE "ScheduledTransferFrequency" AS ENUM ('ONCE', 'WEEKLY', 'MONTHLY', 'CUSTOM_DAYS');
CREATE TYPE "ScheduledTransferStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED', 'FAILED');
CREATE TYPE "ScheduledTransferRunStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED');

CREATE TABLE "scheduled_transfers" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "sender_wallet_id" UUID NOT NULL,
  "recipient_handle" VARCHAR(30) NOT NULL,
  "amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "message" VARCHAR(280),
  "frequency" "ScheduledTransferFrequency" NOT NULL,
  "interval_days" INTEGER,
  "next_execution_at" TIMESTAMPTZ(6) NOT NULL,
  "ends_at" TIMESTAMPTZ(6),
  "max_occurrences" INTEGER,
  "completed_occurrences" INTEGER NOT NULL DEFAULT 0,
  "failure_attempts" INTEGER NOT NULL DEFAULT 0,
  "status" "ScheduledTransferStatus" NOT NULL DEFAULT 'ACTIVE',
  "idempotency_key" VARCHAR(150) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "scheduled_transfers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "scheduled_transfers_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "scheduled_transfers_environment_owner_user_id_idempotency_key_key" UNIQUE ("environment", "owner_user_id", "idempotency_key"),
  CONSTRAINT "scheduled_transfers_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheduled_transfers_sender_wallet_id_fkey" FOREIGN KEY ("sender_wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "scheduled_transfers_status_next_execution_at_idx" ON "scheduled_transfers"("status", "next_execution_at");
CREATE INDEX "scheduled_transfers_owner_user_id_created_at_idx" ON "scheduled_transfers"("owner_user_id", "created_at");

CREATE TABLE "scheduled_transfer_runs" (
  "id" UUID NOT NULL,
  "scheduled_transfer_id" UUID NOT NULL,
  "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
  "status" "ScheduledTransferRunStatus" NOT NULL DEFAULT 'PROCESSING',
  "transfer_id" UUID,
  "failure_code" VARCHAR(100),
  "failure_message" VARCHAR(280),
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "scheduled_transfer_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "scheduled_transfer_runs_transfer_id_key" UNIQUE ("transfer_id"),
  CONSTRAINT "scheduled_transfer_runs_scheduled_transfer_id_scheduled_at_key" UNIQUE ("scheduled_transfer_id", "scheduled_at"),
  CONSTRAINT "scheduled_transfer_runs_scheduled_transfer_id_fkey" FOREIGN KEY ("scheduled_transfer_id") REFERENCES "scheduled_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheduled_transfer_runs_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "scheduled_transfer_runs_status_updated_at_idx" ON "scheduled_transfer_runs"("status", "updated_at");
