CREATE TYPE "CapabilityLifecycleStatus" AS ENUM ('DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED', 'RETIRED');
CREATE TYPE "CapabilityCriticality" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "CapabilityDecisionMode" AS ENUM ('ENABLED', 'DISABLED', 'READ_ONLY', 'SERVICING_ONLY', 'MAINTENANCE');

CREATE TABLE "capability_definitions" (
  "id" UUID NOT NULL,
  "key" VARCHAR(120) NOT NULL,
  "domain" VARCHAR(100) NOT NULL,
  "description" TEXT NOT NULL,
  "criticality" "CapabilityCriticality" NOT NULL,
  "requires_backend_enforcement" BOOLEAN NOT NULL DEFAULT true,
  "default_mode" "CapabilityDecisionMode" NOT NULL DEFAULT 'DISABLED',
  "default_visible" BOOLEAN NOT NULL DEFAULT false,
  "default_backend_enabled" BOOLEAN NOT NULL DEFAULT false,
  "default_new_operations_enabled" BOOLEAN NOT NULL DEFAULT false,
  "default_servicing_enabled" BOOLEAN NOT NULL DEFAULT false,
  "status" "CapabilityLifecycleStatus" NOT NULL DEFAULT 'DRAFT',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "capability_definitions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "capability_rules" (
  "id" UUID NOT NULL,
  "capability_id" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "environment" VARCHAR(30),
  "country_code" CHAR(2),
  "surface" VARCHAR(80),
  "partner_reference" VARCHAR(100),
  "mode" "CapabilityDecisionMode" NOT NULL DEFAULT 'DISABLED',
  "visible" BOOLEAN NOT NULL DEFAULT false,
  "backend_enabled" BOOLEAN NOT NULL DEFAULT false,
  "new_operations_enabled" BOOLEAN NOT NULL DEFAULT false,
  "servicing_enabled" BOOLEAN NOT NULL DEFAULT false,
  "partner_ready" BOOLEAN NOT NULL DEFAULT false,
  "legal_ready" BOOLEAN NOT NULL DEFAULT false,
  "compliance_ready" BOOLEAN NOT NULL DEFAULT false,
  "risk_ready" BOOLEAN NOT NULL DEFAULT false,
  "pricing_ready" BOOLEAN NOT NULL DEFAULT false,
  "reason_code" VARCHAR(100) NOT NULL,
  "config_version" INTEGER NOT NULL,
  "status" "CapabilityLifecycleStatus" NOT NULL DEFAULT 'DRAFT',
  "effective_from" TIMESTAMPTZ(6),
  "effective_until" TIMESTAMPTZ(6),
  "created_by_user_id" UUID,
  "approved_by_user_id" UUID,
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "capability_rules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "capability_rules_capability_id_fkey" FOREIGN KEY ("capability_id") REFERENCES "capability_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "capability_rules_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "capability_rules_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "capability_definitions_key_key" ON "capability_definitions"("key");
CREATE INDEX "capability_definitions_domain_status_idx" ON "capability_definitions"("domain", "status");
CREATE UNIQUE INDEX "capability_rules_capability_id_version_key" ON "capability_rules"("capability_id", "version");
CREATE INDEX "capability_rules_capability_id_status_priority_idx" ON "capability_rules"("capability_id", "status", "priority");
CREATE INDEX "capability_rules_environment_country_code_surface_status_idx" ON "capability_rules"("environment", "country_code", "surface", "status");
