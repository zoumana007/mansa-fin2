CREATE TYPE "OrganizationStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'CLOSED');
CREATE TYPE "StoreStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');
CREATE TYPE "PosRegisterStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');
CREATE TYPE "TerminalType" AS ENUM ('ANDROID_TPE', 'SOFTPOS');
CREATE TYPE "TerminalStatus" AS ENUM ('UNPAIRED', 'PAIRING', 'READY', 'BUSY', 'OFFLINE', 'SUSPENDED', 'MAINTENANCE', 'UPDATE_REQUIRED', 'BATTERY_LOW', 'NETWORK_DEGRADED', 'ERROR', 'RETIRED');
CREATE TYPE "TerminalTrustStatus" AS ENUM ('UNTRUSTED', 'TRUSTED', 'QUARANTINED', 'REVOKED');
CREATE TYPE "TerminalBindingStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED', 'EXPIRED');
CREATE TYPE "PaymentRequestStatus" AS ENUM ('CREATED', 'ROUTING', 'SENT_TO_TERMINAL', 'WAITING_FOR_CUSTOMER', 'AUTHORIZING', 'PENDING', 'SUCCEEDED', 'DECLINED', 'CANCELLED', 'EXPIRED', 'REVERSED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'UNKNOWN');

CREATE TABLE "pay_organizations" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "merchant_profile_id" UUID,
  "legal_name" VARCHAR(250) NOT NULL, "display_name" VARCHAR(200) NOT NULL,
  "status" "OrganizationStatus" NOT NULL DEFAULT 'PENDING_APPROVAL', "country_code" CHAR(2) NOT NULL,
  "default_currency" CHAR(3) NOT NULL, "environment" VARCHAR(30) NOT NULL, "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_organizations_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "pay_stores" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "organization_id" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL, "status" "StoreStatus" NOT NULL DEFAULT 'ACTIVE', "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL, "timezone" VARCHAR(100) NOT NULL, "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_stores_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "pay_registers" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "organization_id" UUID NOT NULL,
  "store_id" UUID NOT NULL, "name" VARCHAR(200) NOT NULL, "status" "PosRegisterStatus" NOT NULL DEFAULT 'ACTIVE',
  "environment" VARCHAR(30) NOT NULL, "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_registers_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "pay_terminals" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "organization_id" UUID NOT NULL,
  "type" "TerminalType" NOT NULL, "status" "TerminalStatus" NOT NULL DEFAULT 'UNPAIRED',
  "trust_status" "TerminalTrustStatus" NOT NULL DEFAULT 'UNTRUSTED',
  "serial_number_hash" CHAR(64), "capabilities" JSONB NOT NULL DEFAULT '[]', "environment" VARCHAR(30) NOT NULL,
  "last_heartbeat_at" TIMESTAMPTZ(6), "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_terminals_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "pay_terminal_bindings" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "organization_id" UUID NOT NULL,
  "register_id" UUID NOT NULL, "terminal_id" UUID NOT NULL,
  "status" "TerminalBindingStatus" NOT NULL DEFAULT 'PENDING', "environment" VARCHAR(30) NOT NULL,
  "valid_from" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expires_at" TIMESTAMPTZ(6),
  "revoked_at" TIMESTAMPTZ(6), "created_by_user_id" UUID NOT NULL, "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pay_terminal_bindings_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "payment_requests" (
  "id" UUID NOT NULL, "public_reference" VARCHAR(50) NOT NULL, "organization_id" UUID NOT NULL,
  "store_id" UUID NOT NULL, "register_id" UUID NOT NULL, "requested_terminal_id" UUID, "actual_terminal_id" UUID,
  "terminal_binding_id" UUID, "payment_id" UUID, "created_by_user_id" UUID NOT NULL,
  "status" "PaymentRequestStatus" NOT NULL DEFAULT 'CREATED', "amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL, "country_code" CHAR(2) NOT NULL, "environment" VARCHAR(30) NOT NULL,
  "idempotency_key" VARCHAR(150) NOT NULL, "request_hash" CHAR(64) NOT NULL, "correlation_id" VARCHAR(100) NOT NULL,
  "sale_id" VARCHAR(100), "order_id" VARCHAR(100), "invoice_id" VARCHAR(100),
  "accepted_methods" JSONB NOT NULL DEFAULT '[]', "pricing_snapshot" JSONB, "risk_context" JSONB,
  "provider_id" VARCHAR(100), "acquirer_id" VARCHAR(100), "provider_reference" VARCHAR(150),
  "route_decision_id" VARCHAR(100), "reroute_reason" VARCHAR(500),
  "mansa_legal_entity_id" VARCHAR(100) NOT NULL, "merchant_legal_entity_id" VARCHAR(100) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL, "completed_at" TIMESTAMPTZ(6), "failure_code" VARCHAR(100), "metadata" JSONB,
  "version" INTEGER NOT NULL DEFAULT 1, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL, CONSTRAINT "payment_requests_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "pay_foundation_audit" (
  "id" UUID NOT NULL, "organization_id" UUID NOT NULL, "environment" VARCHAR(30) NOT NULL,
  "actor_user_id" UUID, "action" VARCHAR(150) NOT NULL,
  "target_type" VARCHAR(100) NOT NULL, "target_id" UUID NOT NULL, "reason" VARCHAR(500),
  "previous_value" JSONB, "new_value" JSONB, "correlation_id" VARCHAR(100),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pay_foundation_audit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pay_organizations_public_reference_key" ON "pay_organizations"("public_reference");
CREATE UNIQUE INDEX "pay_organizations_merchant_profile_id_key" ON "pay_organizations"("merchant_profile_id");
CREATE UNIQUE INDEX "pay_organizations_id_environment_key" ON "pay_organizations"("id", "environment");
CREATE INDEX "pay_organizations_status_country_code_environment_idx" ON "pay_organizations"("status", "country_code", "environment");
CREATE UNIQUE INDEX "pay_stores_public_reference_key" ON "pay_stores"("public_reference");
CREATE UNIQUE INDEX "pay_stores_id_organization_id_environment_key" ON "pay_stores"("id", "organization_id", "environment");
CREATE UNIQUE INDEX "pay_stores_organization_id_environment_public_reference_key" ON "pay_stores"("organization_id", "environment", "public_reference");
CREATE INDEX "pay_stores_organization_id_status_idx" ON "pay_stores"("organization_id", "status");
CREATE UNIQUE INDEX "pay_registers_public_reference_key" ON "pay_registers"("public_reference");
CREATE UNIQUE INDEX "pay_registers_id_organization_id_environment_key" ON "pay_registers"("id", "organization_id", "environment");
CREATE UNIQUE INDEX "pay_registers_organization_id_environment_public_reference_key" ON "pay_registers"("organization_id", "environment", "public_reference");
CREATE INDEX "pay_registers_store_id_status_idx" ON "pay_registers"("store_id", "status");
CREATE UNIQUE INDEX "pay_terminals_public_reference_key" ON "pay_terminals"("public_reference");
CREATE UNIQUE INDEX "pay_terminals_serial_number_hash_key" ON "pay_terminals"("serial_number_hash");
CREATE UNIQUE INDEX "pay_terminals_id_organization_id_environment_key" ON "pay_terminals"("id", "organization_id", "environment");
CREATE UNIQUE INDEX "pay_terminals_organization_id_environment_public_reference_key" ON "pay_terminals"("organization_id", "environment", "public_reference");
CREATE INDEX "pay_terminals_organization_id_status_last_heartbeat_at_idx" ON "pay_terminals"("organization_id", "status", "last_heartbeat_at");
CREATE UNIQUE INDEX "pay_terminal_bindings_public_reference_key" ON "pay_terminal_bindings"("public_reference");
CREATE UNIQUE INDEX "pay_terminal_bindings_id_organization_id_environment_key" ON "pay_terminal_bindings"("id", "organization_id", "environment");
CREATE UNIQUE INDEX "pay_terminal_bindings_id_organization_id_environment_regist_key" ON "pay_terminal_bindings"("id", "organization_id", "environment", "register_id", "terminal_id");
CREATE INDEX "pay_terminal_bindings_register_id_status_idx" ON "pay_terminal_bindings"("register_id", "status");
CREATE INDEX "pay_terminal_bindings_terminal_id_status_idx" ON "pay_terminal_bindings"("terminal_id", "status");
CREATE UNIQUE INDEX "payment_requests_public_reference_key" ON "payment_requests"("public_reference");
CREATE UNIQUE INDEX "payment_requests_payment_id_key" ON "payment_requests"("payment_id");
CREATE UNIQUE INDEX "payment_requests_payment_id_environment_key" ON "payment_requests"("payment_id", "environment");
CREATE UNIQUE INDEX "payment_requests_organization_id_environment_idempotency_ke_key" ON "payment_requests"("organization_id", "environment", "idempotency_key");
CREATE UNIQUE INDEX "payments_id_environment_key" ON "payments"("id", "environment");
CREATE INDEX "payment_requests_organization_id_status_created_at_idx" ON "payment_requests"("organization_id", "status", "created_at");
CREATE INDEX "payment_requests_correlation_id_idx" ON "payment_requests"("correlation_id");
CREATE INDEX "payment_requests_sale_id_idx" ON "payment_requests"("sale_id");
CREATE INDEX "payment_requests_order_id_idx" ON "payment_requests"("order_id");
CREATE INDEX "payment_requests_invoice_id_idx" ON "payment_requests"("invoice_id");
CREATE INDEX "payment_requests_provider_reference_idx" ON "payment_requests"("provider_reference");
CREATE INDEX "pay_foundation_audit_organization_id_target_type_target_id__idx" ON "pay_foundation_audit"("organization_id", "target_type", "target_id", "created_at");
CREATE INDEX "pay_foundation_audit_actor_user_id_created_at_idx" ON "pay_foundation_audit"("actor_user_id", "created_at");
CREATE INDEX "pay_foundation_audit_correlation_id_idx" ON "pay_foundation_audit"("correlation_id");

ALTER TABLE "pay_organizations" ADD CONSTRAINT "pay_organizations_merchant_profile_id_fkey" FOREIGN KEY ("merchant_profile_id") REFERENCES "merchant_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_stores" ADD CONSTRAINT "pay_stores_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_registers" ADD CONSTRAINT "pay_registers_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_registers" ADD CONSTRAINT "pay_registers_store_id_organization_id_environment_fkey" FOREIGN KEY ("store_id", "organization_id", "environment") REFERENCES "pay_stores"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_terminals" ADD CONSTRAINT "pay_terminals_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_terminal_bindings" ADD CONSTRAINT "pay_terminal_bindings_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_terminal_bindings" ADD CONSTRAINT "pay_terminal_bindings_register_id_organization_id_environm_fkey" FOREIGN KEY ("register_id", "organization_id", "environment") REFERENCES "pay_registers"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_terminal_bindings" ADD CONSTRAINT "pay_terminal_bindings_terminal_id_organization_id_environm_fkey" FOREIGN KEY ("terminal_id", "organization_id", "environment") REFERENCES "pay_terminals"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_terminal_bindings" ADD CONSTRAINT "pay_terminal_bindings_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_store_id_organization_id_environment_fkey" FOREIGN KEY ("store_id", "organization_id", "environment") REFERENCES "pay_stores"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_register_id_organization_id_environment_fkey" FOREIGN KEY ("register_id", "organization_id", "environment") REFERENCES "pay_registers"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_requested_terminal_id_organization_id_env_fkey" FOREIGN KEY ("requested_terminal_id", "organization_id", "environment") REFERENCES "pay_terminals"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_actual_terminal_id_organization_id_enviro_fkey" FOREIGN KEY ("actual_terminal_id", "organization_id", "environment") REFERENCES "pay_terminals"("id", "organization_id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_terminal_binding_id_organization_id_envir_fkey" FOREIGN KEY ("terminal_binding_id", "organization_id", "environment", "register_id", "actual_terminal_id") REFERENCES "pay_terminal_bindings"("id", "organization_id", "environment", "register_id", "terminal_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_payment_id_environment_fkey" FOREIGN KEY ("payment_id", "environment") REFERENCES "payments"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_foundation_audit" ADD CONSTRAINT "pay_foundation_audit_organization_id_environment_fkey" FOREIGN KEY ("organization_id", "environment") REFERENCES "pay_organizations"("id", "environment") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pay_foundation_audit" ADD CONSTRAINT "pay_foundation_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
ALTER TABLE "pay_organizations" ADD CONSTRAINT "pay_organizations_values_valid" CHECK ("version" > 0);
ALTER TABLE "pay_stores" ADD CONSTRAINT "pay_stores_values_valid" CHECK ("version" > 0);
ALTER TABLE "pay_registers" ADD CONSTRAINT "pay_registers_values_valid" CHECK ("version" > 0);
ALTER TABLE "pay_terminals" ADD CONSTRAINT "pay_terminals_values_valid" CHECK (
  "version" > 0 AND jsonb_typeof("capabilities") = 'array'
  AND ("trust_status" = 'TRUSTED' OR "status" NOT IN ('READY', 'BUSY'))
);
ALTER TABLE "pay_terminal_bindings" ADD CONSTRAINT "pay_terminal_bindings_dates_valid" CHECK (
  "version" > 0 AND ("expires_at" IS NULL OR "expires_at" > "valid_from") AND ("revoked_at" IS NULL OR "revoked_at" >= "valid_from")
  AND ("status" <> 'REVOKED' OR "revoked_at" IS NOT NULL)
  AND ("status" <> 'EXPIRED' OR "expires_at" IS NOT NULL)
  AND ("status" NOT IN ('PENDING', 'ACTIVE') OR "revoked_at" IS NULL)
);
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_values_valid" CHECK (
  "amount" > 0 AND "version" > 0 AND "expires_at" > "created_at" AND jsonb_typeof("accepted_methods") = 'array'
  AND (("terminal_binding_id" IS NULL AND "actual_terminal_id" IS NULL) OR ("terminal_binding_id" IS NOT NULL AND "actual_terminal_id" IS NOT NULL))
);
CREATE UNIQUE INDEX "pay_terminal_bindings_active_register_terminal_key"
  ON "pay_terminal_bindings"("register_id", "terminal_id", "environment") WHERE "status" IN ('PENDING', 'ACTIVE');
CREATE FUNCTION protect_pay_foundation_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'MANSA Pay foundation audit is immutable'; END $$;
CREATE TRIGGER pay_foundation_audit_immutable BEFORE UPDATE OR DELETE ON "pay_foundation_audit" FOR EACH ROW EXECUTE FUNCTION protect_pay_foundation_audit();
-- PrismaUnsupportedEnd

ALTER TYPE "PaymentStatus" ADD VALUE 'UNKNOWN';
