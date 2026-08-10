ALTER TABLE "cash_limit_rules"
  ADD COLUMN "daily_amount_limit" BIGINT,
  ADD COLUMN "daily_count_limit" INTEGER,
  ADD COLUMN "time_zone" VARCHAR(100) NOT NULL DEFAULT 'UTC';

CREATE TABLE "cash_limit_counters" (
  "id" UUID NOT NULL,
  "limit_rule_id" UUID NOT NULL,
  "wallet_id" UUID NOT NULL,
  "operation_type" "CashFeeOperationType" NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "window_date" DATE NOT NULL,
  "consumed_amount" BIGINT NOT NULL DEFAULT 0,
  "consumed_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "cash_limit_counters_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cash_limit_counters_wallet_id_operation_type_country_code_c_key" ON "cash_limit_counters"("wallet_id", "operation_type", "country_code", "currency_code", "environment", "window_date");
CREATE INDEX "cash_limit_counters_wallet_id_window_date_idx" ON "cash_limit_counters"("wallet_id", "window_date");
ALTER TABLE "cash_limit_counters" ADD CONSTRAINT "cash_limit_counters_limit_rule_id_fkey" FOREIGN KEY ("limit_rule_id") REFERENCES "cash_limit_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_limit_counters" ADD CONSTRAINT "cash_limit_counters_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "cash_limit_rules" ADD CONSTRAINT "cash_limit_rules_daily_values_valid" CHECK (
  ("daily_amount_limit" IS NULL OR "daily_amount_limit" >= "maximum_amount") AND
  ("daily_count_limit" IS NULL OR "daily_count_limit" > 0)
);
ALTER TABLE "cash_limit_counters" ADD CONSTRAINT "cash_limit_counters_values_valid" CHECK (
  "consumed_amount" > 0 AND "consumed_count" > 0
);
CREATE OR REPLACE FUNCTION protect_cash_limit_rule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'cash limit rules are immutable'; END IF;
  IF OLD."status" <> 'DRAFT' AND ROW(NEW."operation_type", NEW."country_code", NEW."currency_code", NEW."environment", NEW."rule_version", NEW."minimum_amount", NEW."maximum_amount", NEW."daily_amount_limit", NEW."daily_count_limit", NEW."time_zone", NEW."effective_from", NEW."reason", NEW."created_by_user_id") IS DISTINCT FROM ROW(OLD."operation_type", OLD."country_code", OLD."currency_code", OLD."environment", OLD."rule_version", OLD."minimum_amount", OLD."maximum_amount", OLD."daily_amount_limit", OLD."daily_count_limit", OLD."time_zone", OLD."effective_from", OLD."reason", OLD."created_by_user_id") THEN
    RAISE EXCEPTION 'approved cash limit rule values are immutable';
  END IF;
  RETURN NEW;
END $$;
-- PrismaUnsupportedEnd
