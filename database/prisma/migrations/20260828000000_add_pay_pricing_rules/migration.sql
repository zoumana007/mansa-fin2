CREATE TYPE "PayPricingRuleStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'ACTIVE', 'RETIRED');

CREATE TABLE "pay_pricing_rules" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "operating_context_id" UUID NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "method" "PayAcceptedMethod" NOT NULL,
  "status" "PayPricingRuleStatus" NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL,
  "fixed_fee_amount" BIGINT NOT NULL DEFAULT 0,
  "variable_fee_bps" INTEGER NOT NULL DEFAULT 0,
  "minimum_fee_amount" BIGINT,
  "maximum_fee_amount" BIGINT,
  "tax_bps" INTEGER NOT NULL DEFAULT 0,
  "mansa_commission_bps" INTEGER NOT NULL DEFAULT 0,
  "merchant_commission_bps" INTEGER NOT NULL DEFAULT 0,
  "partner_commission_bps" INTEGER NOT NULL DEFAULT 0,
  "effective_from" TIMESTAMPTZ(6) NOT NULL,
  "effective_to" TIMESTAMPTZ(6),
  "idempotency_key" VARCHAR(150) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "activated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_pricing_rules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pay_pricing_rules_organization_id_environment_idempotency_k_key" ON "pay_pricing_rules"("organization_id", "environment", "idempotency_key");
CREATE UNIQUE INDEX "pay_pricing_rules_operating_context_id_method_version_key" ON "pay_pricing_rules"("operating_context_id", "method", "version");
CREATE INDEX "pay_pricing_rules_operating_context_id_method_status_effect_idx" ON "pay_pricing_rules"("operating_context_id", "method", "status", "effective_from");

ALTER TABLE "pay_pricing_rules" ADD CONSTRAINT "pay_pricing_rules_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_pricing_rules" ADD CONSTRAINT "pay_pricing_rules_operating_context_id_organization_id_env_fkey" FOREIGN KEY ("operating_context_id", "organization_id", "environment") REFERENCES "pay_operating_contexts"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "risk_level", "created_at") VALUES
  (gen_random_uuid(), 'pay.pricing.manage', 'Create and submit MANSA Pay pricing rules', 'HIGH', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'pay.pricing.approve', 'Approve, activate and retire MANSA Pay pricing rules', 'CRITICAL', CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
