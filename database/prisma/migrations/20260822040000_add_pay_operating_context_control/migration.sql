ALTER TYPE "PayOperatingContextStatus" ADD VALUE 'DRAFT' BEFORE 'ACTIVE';
ALTER TYPE "PayOperatingContextStatus" ADD VALUE 'IN_REVIEW' BEFORE 'ACTIVE';
ALTER TYPE "PayOperatingContextStatus" ADD VALUE 'APPROVED' BEFORE 'ACTIVE';
CREATE TYPE "PayOrganizationEntitlementLevel" AS ENUM ('PILOT', 'LIMITED');
CREATE TYPE "PayOrganizationEntitlementStatus" AS ENUM ('DRAFT', 'APPROVED', 'ACTIVE', 'SUSPENDED', 'RETIRED');

ALTER TABLE "pay_operating_contexts" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
ALTER TABLE "pay_operating_contexts"
  ADD COLUMN "idempotency_key" VARCHAR(150), ADD COLUMN "request_hash" CHAR(64),
  ADD COLUMN "created_by_user_id" UUID, ADD COLUMN "submitted_by_user_id" UUID,
  ADD COLUMN "approved_by_user_id" UUID, ADD COLUMN "activated_by_user_id" UUID,
  ADD COLUMN "suspended_by_user_id" UUID, ADD COLUMN "retired_by_user_id" UUID;

ALTER TABLE "payment_requests"
  ADD COLUMN "operating_context_policy_version" INTEGER,
  ADD COLUMN "method_capability_snapshot" JSONB,
  ADD COLUMN "organization_entitlement_snapshot" JSONB;

CREATE TABLE "pay_method_capabilities" (
  "id" UUID NOT NULL, "operating_context_id" UUID NOT NULL, "organization_id" UUID NOT NULL,
  "environment" VARCHAR(30) NOT NULL, "method" "PayAcceptedMethod" NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false, "country_ready" BOOLEAN NOT NULL DEFAULT false,
  "legal_ready" BOOLEAN NOT NULL DEFAULT false, "compliance_ready" BOOLEAN NOT NULL DEFAULT false,
  "risk_ready" BOOLEAN NOT NULL DEFAULT false, "pricing_ready" BOOLEAN NOT NULL DEFAULT false,
  "provider_ready" BOOLEAN NOT NULL DEFAULT false, "requires_terminal" BOOLEAN NOT NULL DEFAULT false,
  "required_terminal_capabilities" TEXT[], "qr_scheme_reference" VARCHAR(100),
  "acquirer_reference" VARCHAR(100), "mobile_money_provider_reference" VARCHAR(100),
  "configuration_reference" VARCHAR(150) NOT NULL, "configuration_version" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_method_capabilities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pay_organization_entitlements" (
  "id" UUID NOT NULL, "organization_id" UUID NOT NULL, "method_capability_id" UUID NOT NULL,
  "environment" VARCHAR(30) NOT NULL, "level" "PayOrganizationEntitlementLevel" NOT NULL,
  "status" "PayOrganizationEntitlementStatus" NOT NULL DEFAULT 'DRAFT',
  "valid_from" TIMESTAMPTZ(6) NOT NULL, "expires_at" TIMESTAMPTZ(6), "reason" VARCHAR(500) NOT NULL,
  "created_by_user_id" UUID NOT NULL, "approved_by_user_id" UUID, "activated_by_user_id" UUID,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_organization_entitlements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pay_operating_contexts_organization_id_environment_idempote_key" ON "pay_operating_contexts"("organization_id", "environment", "idempotency_key");
CREATE UNIQUE INDEX "pay_method_capabilities_operating_context_id_method_key" ON "pay_method_capabilities"("operating_context_id", "method");
CREATE UNIQUE INDEX "pay_method_capabilities_id_organization_id_environment_key" ON "pay_method_capabilities"("id", "organization_id", "environment");
CREATE INDEX "pay_method_capabilities_organization_id_environment_method__idx" ON "pay_method_capabilities"("organization_id", "environment", "method", "enabled");
CREATE UNIQUE INDEX "pay_organization_entitlements_id_organization_id_environmen_key" ON "pay_organization_entitlements"("id", "organization_id", "environment");
CREATE UNIQUE INDEX "pay_organization_entitlements_organization_id_environment_m_key" ON "pay_organization_entitlements"("organization_id", "environment", "method_capability_id", "level");
CREATE INDEX "pay_organization_entitlements_organization_id_environment_s_idx" ON "pay_organization_entitlements"("organization_id", "environment", "status", "valid_from");

ALTER TABLE "pay_method_capabilities" ADD CONSTRAINT "pay_method_capabilities_operating_context_id_organization__fkey" FOREIGN KEY ("operating_context_id", "organization_id", "environment") REFERENCES "pay_operating_contexts"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_organization_entitlements" ADD CONSTRAINT "pay_organization_entitlements_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_organization_entitlements" ADD CONSTRAINT "pay_organization_entitlements_method_capability_id_organiz_fkey" FOREIGN KEY ("method_capability_id", "organization_id", "environment") REFERENCES "pay_method_capabilities"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "pay_method_capabilities" ALTER COLUMN "required_terminal_capabilities" SET NOT NULL;
ALTER TABLE "pay_method_capabilities" ADD CONSTRAINT "pay_method_capability_gate_valid" CHECK (
  "configuration_version" > 0 AND
  (("method" = 'MANSA_QR' AND "qr_scheme_reference" IS NOT NULL AND "acquirer_reference" IS NULL AND "mobile_money_provider_reference" IS NULL) OR
   ("method" IN ('CARD_CONTACTLESS', 'CARD_CHIP') AND "acquirer_reference" IS NOT NULL AND "qr_scheme_reference" IS NULL AND "mobile_money_provider_reference" IS NULL AND "requires_terminal") OR
   ("method" = 'MOBILE_MONEY' AND "mobile_money_provider_reference" IS NOT NULL AND "qr_scheme_reference" IS NULL AND "acquirer_reference" IS NULL))
);
ALTER TABLE "pay_organization_entitlements" ADD CONSTRAINT "pay_organization_entitlement_dates_valid" CHECK ("expires_at" IS NULL OR "expires_at" > "valid_from");
CREATE UNIQUE INDEX "pay_organization_entitlements_one_active_level_key" ON "pay_organization_entitlements"("organization_id", "environment", "method_capability_id") WHERE "status" = 'ACTIVE';
CREATE OR REPLACE FUNCTION enforce_pay_operating_context_control() RETURNS trigger AS $$
BEGIN
  IF NEW.status IN ('IN_REVIEW','APPROVED','ACTIVE') AND NEW.created_by_user_id IS NULL THEN RAISE EXCEPTION 'maker required'; END IF;
  IF NEW.status IN ('APPROVED','ACTIVE') AND (NEW.approved_by_user_id IS NULL OR NEW.approved_by_user_id = NEW.created_by_user_id) THEN RAISE EXCEPTION 'independent checker required'; END IF;
  IF NEW.status = 'ACTIVE' AND (NEW.activated_by_user_id IS NULL OR NEW.activated_by_user_id = NEW.created_by_user_id) THEN RAISE EXCEPTION 'independent activator required'; END IF;
  IF TG_OP = 'UPDATE' AND NOT ((OLD.status='DRAFT' AND NEW.status='IN_REVIEW') OR (OLD.status='IN_REVIEW' AND NEW.status='APPROVED') OR (OLD.status='APPROVED' AND NEW.status='ACTIVE') OR (OLD.status='ACTIVE' AND NEW.status='SUSPENDED') OR (OLD.status IN ('DRAFT','IN_REVIEW','APPROVED','ACTIVE','SUSPENDED') AND NEW.status='RETIRED') OR OLD.status=NEW.status) THEN RAISE EXCEPTION 'invalid operating context transition'; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER pay_operating_context_control_trigger BEFORE INSERT OR UPDATE ON "pay_operating_contexts" FOR EACH ROW EXECUTE FUNCTION enforce_pay_operating_context_control();
CREATE OR REPLACE FUNCTION audit_pay_operating_context_control() RETURNS trigger AS $$
DECLARE actor UUID;
BEGIN
  actor := COALESCE(NEW.retired_by_user_id, NEW.suspended_by_user_id, NEW.activated_by_user_id, NEW.approved_by_user_id, NEW.submitted_by_user_id, NEW.created_by_user_id);
  INSERT INTO "pay_foundation_audit" ("id","organization_id","environment","actor_user_id","action","target_type","target_id","previous_value","new_value","created_at")
  VALUES (gen_random_uuid(),NEW.organization_id,NEW.environment,actor,'pay.operating_context.lifecycle','PayOperatingContext',NEW.id,CASE WHEN TG_OP='UPDATE' THEN jsonb_build_object('status',OLD.status,'policyVersion',OLD.policy_version) ELSE NULL END,jsonb_build_object('status',NEW.status,'policyVersion',NEW.policy_version),CURRENT_TIMESTAMP);
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER pay_operating_context_audit_trigger AFTER INSERT OR UPDATE OF status ON "pay_operating_contexts" FOR EACH ROW EXECUTE FUNCTION audit_pay_operating_context_control();

CREATE OR REPLACE FUNCTION enforce_pay_entitlement_control() RETURNS trigger AS $$
BEGIN
  IF NEW.status IN ('APPROVED','ACTIVE') AND (NEW.approved_by_user_id IS NULL OR NEW.approved_by_user_id = NEW.created_by_user_id) THEN RAISE EXCEPTION 'independent entitlement checker required'; END IF;
  IF NEW.status = 'ACTIVE' AND (NEW.activated_by_user_id IS NULL OR NEW.activated_by_user_id = NEW.created_by_user_id) THEN RAISE EXCEPTION 'independent entitlement activator required'; END IF;
  IF TG_OP='UPDATE' AND NOT ((OLD.status='DRAFT' AND NEW.status='APPROVED') OR (OLD.status='APPROVED' AND NEW.status='ACTIVE') OR (OLD.status='ACTIVE' AND NEW.status='SUSPENDED') OR (OLD.status IN ('DRAFT','APPROVED','ACTIVE','SUSPENDED') AND NEW.status='RETIRED') OR OLD.status=NEW.status) THEN RAISE EXCEPTION 'invalid entitlement transition'; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER pay_entitlement_control_trigger BEFORE INSERT OR UPDATE ON "pay_organization_entitlements" FOR EACH ROW EXECUTE FUNCTION enforce_pay_entitlement_control();
CREATE OR REPLACE FUNCTION audit_pay_entitlement_control() RETURNS trigger AS $$
BEGIN
  INSERT INTO "pay_foundation_audit" ("id","organization_id","environment","actor_user_id","action","target_type","target_id","previous_value","new_value","reason","created_at")
  VALUES (gen_random_uuid(),NEW.organization_id,NEW.environment,COALESCE(NEW.activated_by_user_id,NEW.approved_by_user_id,NEW.created_by_user_id),'pay.organization_entitlement.lifecycle','PayOrganizationEntitlement',NEW.id,CASE WHEN TG_OP='UPDATE' THEN jsonb_build_object('status',OLD.status) ELSE NULL END,jsonb_build_object('status',NEW.status,'level',NEW.level,'methodCapabilityId',NEW.method_capability_id),NEW.reason,CURRENT_TIMESTAMP);
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER pay_entitlement_audit_trigger AFTER INSERT OR UPDATE OF status ON "pay_organization_entitlements" FOR EACH ROW EXECUTE FUNCTION audit_pay_entitlement_control();
-- PrismaUnsupportedEnd

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
 ('00000000-0000-4000-8000-000000000986', 'pay.operating_context.read', 'Consulter les contextes MANSA Pay', false),
 ('00000000-0000-4000-8000-000000000987', 'pay.operating_context.create', 'Créer un brouillon de contexte MANSA Pay', true),
 ('00000000-0000-4000-8000-000000000988', 'pay.operating_context.submit', 'Soumettre un contexte MANSA Pay', true),
 ('00000000-0000-4000-8000-000000000989', 'pay.operating_context.approve', 'Approuver un contexte MANSA Pay', true),
 ('00000000-0000-4000-8000-000000000990', 'pay.operating_context.activate', 'Activer un contexte MANSA Pay', true),
 ('00000000-0000-4000-8000-000000000991', 'pay.operating_context.suspend', 'Suspendre un contexte MANSA Pay', true),
 ('00000000-0000-4000-8000-000000000992', 'pay.operating_context.retire', 'Retirer un contexte MANSA Pay', true),
 ('00000000-0000-4000-8000-000000000993', 'pay.method_capability.manage', 'Gérer les capabilities MANSA Pay', true),
 ('00000000-0000-4000-8000-000000000994', 'pay.organization_entitlement.manage', 'Gérer les droits organisation MANSA Pay', true);
