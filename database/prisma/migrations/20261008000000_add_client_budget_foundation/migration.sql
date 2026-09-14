CREATE TYPE "ClientBudgetScope" AS ENUM ('CATEGORY', 'PERIOD', 'MERCHANT', 'CARD', 'PROJECT', 'GROUP', 'COUNTRY');
CREATE TYPE "ClientBudgetStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');
CREATE TABLE "client_budgets" (
  "id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "scope" "ClientBudgetScope" NOT NULL,
  "scope_value" VARCHAR(160),
  "currency_code" CHAR(3) NOT NULL,
  "limit_amount" BIGINT NOT NULL,
  "period_start" TIMESTAMPTZ(6) NOT NULL,
  "period_end" TIMESTAMPTZ(6) NOT NULL,
  "status" "ClientBudgetStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_budgets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_budgets_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "client_budgets_owner_user_id_status_period_end_idx" ON "client_budgets"("owner_user_id", "status", "period_end");
