CREATE TABLE "cash_limit_rules" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "operation_type" "CashFeeOperationType" NOT NULL,
  "status" "CashFeeRuleStatus" NOT NULL DEFAULT 'DRAFT',
  "country_code" CHAR(2) NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "rule_version" INTEGER NOT NULL,
  "minimum_amount" BIGINT NOT NULL DEFAULT 1,
  "maximum_amount" BIGINT NOT NULL,
  "effective_from" TIMESTAMPTZ(6) NOT NULL,
  "effective_to" TIMESTAMPTZ(6),
  "reason" VARCHAR(500) NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "approved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cash_limit_rules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cash_limit_rules_public_reference_key" ON "cash_limit_rules"("public_reference");
CREATE UNIQUE INDEX "cash_limit_rules_operation_type_country_code_currency_code__key" ON "cash_limit_rules"("operation_type", "country_code", "currency_code", "environment", "rule_version");
CREATE INDEX "cash_limit_rules_operation_type_country_code_currency_code__idx" ON "cash_limit_rules"("operation_type", "country_code", "currency_code", "environment", "status", "effective_from");

ALTER TABLE "cash_limit_rules" ADD CONSTRAINT "cash_limit_rules_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_limit_rules" ADD CONSTRAINT "cash_limit_rules_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cash_deposits" ADD COLUMN "limit_rule_id" UUID, ADD COLUMN "limit_rule_version" INTEGER;
ALTER TABLE "cash_withdrawal_authorizations" ADD COLUMN "limit_rule_id" UUID, ADD COLUMN "limit_rule_version" INTEGER;
ALTER TABLE "cash_withdrawals" ADD COLUMN "limit_rule_id" UUID, ADD COLUMN "limit_rule_version" INTEGER;
ALTER TABLE "cash_deposits" ADD CONSTRAINT "cash_deposits_limit_rule_id_fkey" FOREIGN KEY ("limit_rule_id") REFERENCES "cash_limit_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_withdrawal_authorizations" ADD CONSTRAINT "cash_withdrawal_authorizations_limit_rule_id_fkey" FOREIGN KEY ("limit_rule_id") REFERENCES "cash_limit_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cash_withdrawals" ADD CONSTRAINT "cash_withdrawals_limit_rule_id_fkey" FOREIGN KEY ("limit_rule_id") REFERENCES "cash_limit_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "cash_limit_rules" ADD CONSTRAINT "cash_limit_rules_values_valid" CHECK (
  "rule_version" > 0 AND "minimum_amount" > 0 AND "maximum_amount" >= "minimum_amount" AND
  ("effective_to" IS NULL OR "effective_to" > "effective_from")
);
CREATE UNIQUE INDEX "cash_limit_rules_one_active_context_key" ON "cash_limit_rules"("operation_type", "country_code", "currency_code", "environment") WHERE "status" = 'ACTIVE';
CREATE FUNCTION protect_cash_limit_rule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'cash limit rules are immutable'; END IF;
  IF OLD."status" <> 'DRAFT' AND ROW(NEW."operation_type", NEW."country_code", NEW."currency_code", NEW."environment", NEW."rule_version", NEW."minimum_amount", NEW."maximum_amount", NEW."effective_from", NEW."reason", NEW."created_by_user_id") IS DISTINCT FROM ROW(OLD."operation_type", OLD."country_code", OLD."currency_code", OLD."environment", OLD."rule_version", OLD."minimum_amount", OLD."maximum_amount", OLD."effective_from", OLD."reason", OLD."created_by_user_id") THEN
    RAISE EXCEPTION 'approved cash limit rule values are immutable';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cash_limit_rules_immutable BEFORE UPDATE OR DELETE ON "cash_limit_rules" FOR EACH ROW EXECUTE FUNCTION protect_cash_limit_rule();
-- PrismaUnsupportedEnd

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000956', 'limits.policy.read', 'Consulter les politiques de plafonds', true),
  ('00000000-0000-4000-8000-000000000957', 'limits.policy.create', 'Créer les politiques de plafonds', true),
  ('00000000-0000-4000-8000-000000000958', 'limits.policy.approve', 'Approuver les politiques de plafonds', true);
