CREATE TABLE "entitlement_grants" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "code" VARCHAR(100) NOT NULL,
  "country_code" CHAR(2),
  "environment" VARCHAR(30),
  "valid_from" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(6),
  "revoked_at" TIMESTAMPTZ(6),
  "reason" VARCHAR(500) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "entitlement_grants_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "entitlement_grants_user_id_code_revoked_at_expires_at_idx"
  ON "entitlement_grants"("user_id", "code", "revoked_at", "expires_at");
CREATE INDEX "entitlement_grants_code_country_code_environment_idx"
  ON "entitlement_grants"("code", "country_code", "environment");
ALTER TABLE "entitlement_grants" ADD CONSTRAINT "entitlement_grants_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PrismaUnsupportedStart
CREATE UNIQUE INDEX "entitlement_grants_active_scope_key"
  ON "entitlement_grants"("user_id", "code", COALESCE("country_code", ''), COALESCE("environment", ''))
  WHERE "revoked_at" IS NULL;

-- Preserve access for every Agent already enrolled before this capability existed.
INSERT INTO "entitlement_grants" (
  "id", "user_id", "code", "country_code", "environment", "reason"
)
SELECT
  gen_random_uuid(), "owner_user_id", 'agent.access', "country_code", "environment",
  'Backfill existing Cash Agent access'
FROM "cash_agents";

ALTER TABLE "entitlement_grants" ADD CONSTRAINT "entitlement_grants_dates_valid" CHECK (
  ("expires_at" IS NULL OR "expires_at" > "valid_from")
  AND ("revoked_at" IS NULL OR "revoked_at" >= "valid_from")
);
-- PrismaUnsupportedEnd
