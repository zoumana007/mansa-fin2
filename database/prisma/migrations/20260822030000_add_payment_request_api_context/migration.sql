CREATE TYPE "PayAcceptedMethod" AS ENUM ('MANSA_QR', 'CARD_CONTACTLESS', 'CARD_CHIP', 'MOBILE_MONEY');
CREATE TYPE "PayOperatingContextStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'RETIRED');

CREATE TABLE "pay_operating_contexts" (
  "id" UUID NOT NULL, "organization_id" UUID NOT NULL, "country_code" CHAR(2) NOT NULL,
  "currency_code" CHAR(3) NOT NULL, "environment" VARCHAR(30) NOT NULL,
  "mansa_legal_entity_id" VARCHAR(100) NOT NULL, "merchant_legal_entity_id" VARCHAR(100) NOT NULL,
  "allowed_payment_methods" "PayAcceptedMethod"[], "status" "PayOperatingContextStatus" NOT NULL DEFAULT 'ACTIVE',
  "policy_version" INTEGER NOT NULL, "effective_from" TIMESTAMPTZ(6) NOT NULL, "effective_to" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_operating_contexts_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "payment_requests" ADD COLUMN "operator_session_id" UUID, ADD COLUMN "operating_context_id" UUID;

CREATE INDEX "payment_requests_operator_session_id_created_at_idx" ON "payment_requests"("operator_session_id", "created_at");
CREATE INDEX "payment_requests_operating_context_id_idx" ON "payment_requests"("operating_context_id");
CREATE INDEX "pay_operating_contexts_organization_id_country_code_currenc_idx" ON "pay_operating_contexts"("organization_id", "country_code", "currency_code", "environment", "status");
CREATE UNIQUE INDEX "pay_operating_contexts_id_organization_id_environment_key" ON "pay_operating_contexts"("id", "organization_id", "environment");
CREATE UNIQUE INDEX "pay_operating_contexts_id_organization_id_environment_count_key" ON "pay_operating_contexts"("id", "organization_id", "environment", "country_code", "currency_code", "mansa_legal_entity_id", "merchant_legal_entity_id");
CREATE UNIQUE INDEX "pay_operating_contexts_organization_id_country_code_currenc_key" ON "pay_operating_contexts"("organization_id", "country_code", "currency_code", "environment", "policy_version");
CREATE UNIQUE INDEX "pay_operator_sessions_id_organization_id_environment_key" ON "pay_operator_sessions"("id", "organization_id", "environment");
CREATE UNIQUE INDEX "pay_operator_sessions_id_organization_id_environment_regist_key" ON "pay_operator_sessions"("id", "organization_id", "environment", "register_id", "store_id");

ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_operator_session_id_organization_id_envir_fkey" FOREIGN KEY ("operator_session_id", "organization_id", "environment", "register_id", "store_id") REFERENCES "pay_operator_sessions"("id", "organization_id", "environment", "register_id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_operating_context_id_organization_id_envi_fkey" FOREIGN KEY ("operating_context_id", "organization_id", "environment", "country_code", "currency_code", "mansa_legal_entity_id", "merchant_legal_entity_id") REFERENCES "pay_operating_contexts"("id", "organization_id", "environment", "country_code", "currency_code", "mansa_legal_entity_id", "merchant_legal_entity_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_operating_contexts" ADD CONSTRAINT "pay_operating_contexts_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('00000000-0000-4000-8000-000000000983', 'pay.payment_request.create', 'Créer une intention de paiement MANSA Pay', true),
  ('00000000-0000-4000-8000-000000000984', 'pay.payment_request.read', 'Consulter ses intentions de paiement MANSA Pay', false),
  ('00000000-0000-4000-8000-000000000985', 'pay.payment_request.cancel', 'Annuler une intention de paiement MANSA Pay', true);

-- PrismaUnsupportedStart
ALTER TABLE "pay_operating_contexts" ALTER COLUMN "allowed_payment_methods" SET NOT NULL;
ALTER TABLE "pay_operating_contexts" ADD CONSTRAINT "pay_operating_contexts_values_valid" CHECK (
  "policy_version" > 0 AND cardinality("allowed_payment_methods") > 0
  AND ("effective_to" IS NULL OR "effective_to" > "effective_from")
);
CREATE UNIQUE INDEX "pay_operating_contexts_one_active_key"
  ON "pay_operating_contexts"("organization_id", "country_code", "currency_code", "environment")
  WHERE "status" = 'ACTIVE';
-- PrismaUnsupportedEnd
