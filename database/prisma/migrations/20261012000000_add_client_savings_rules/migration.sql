CREATE TYPE "ClientSavingsRuleFrequency" AS ENUM ('WEEKLY', 'MONTHLY', 'CUSTOM_DAYS');
CREATE TYPE "ClientSavingsRuleStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED');
CREATE TYPE "ClientSavingsRuleRunStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED');

CREATE TABLE "client_savings_rules" (
  "id" UUID NOT NULL,
  "vault_id" UUID NOT NULL,
  "source_wallet_id" UUID NOT NULL,
  "amount" BIGINT NOT NULL,
  "frequency" "ClientSavingsRuleFrequency" NOT NULL,
  "interval_days" INTEGER,
  "next_execution_at" TIMESTAMPTZ(6) NOT NULL,
  "ends_at" TIMESTAMPTZ(6),
  "max_occurrences" INTEGER,
  "completed_occurrences" INTEGER NOT NULL DEFAULT 0,
  "failure_attempts" INTEGER NOT NULL DEFAULT 0,
  "status" "ClientSavingsRuleStatus" NOT NULL DEFAULT 'ACTIVE',
  "idempotency_key" VARCHAR(100) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_savings_rules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_savings_rules_vault_id_fkey" FOREIGN KEY ("vault_id") REFERENCES "client_savings_vaults"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_savings_rules_source_wallet_id_fkey" FOREIGN KEY ("source_wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "client_savings_rules_vault_id_idempotency_key_key" ON "client_savings_rules"("vault_id", "idempotency_key");
CREATE INDEX "client_savings_rules_status_next_execution_at_idx" ON "client_savings_rules"("status", "next_execution_at");

CREATE TABLE "client_savings_rule_runs" (
  "id" UUID NOT NULL,
  "rule_id" UUID NOT NULL,
  "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
  "status" "ClientSavingsRuleRunStatus" NOT NULL DEFAULT 'PROCESSING',
  "ledger_transaction_id" UUID,
  "failure_code" VARCHAR(100),
  "failure_message" VARCHAR(280),
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_savings_rule_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_savings_rule_runs_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "client_savings_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_savings_rule_runs_ledger_transaction_id_fkey" FOREIGN KEY ("ledger_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "client_savings_rule_runs_ledger_transaction_id_key" ON "client_savings_rule_runs"("ledger_transaction_id");
CREATE UNIQUE INDEX "client_savings_rule_runs_rule_id_scheduled_at_key" ON "client_savings_rule_runs"("rule_id", "scheduled_at");
CREATE INDEX "client_savings_rule_runs_status_updated_at_idx" ON "client_savings_rule_runs"("status", "updated_at");
