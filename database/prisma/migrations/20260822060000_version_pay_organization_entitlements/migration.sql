DROP INDEX "pay_organization_entitlements_organization_id_environment_m_key";
ALTER TABLE "pay_organization_entitlements"
  ADD COLUMN "idempotency_key" VARCHAR(150),
  ADD COLUMN "request_hash" CHAR(64);

-- PrismaUnsupportedStart
UPDATE "pay_organization_entitlements"
SET "idempotency_key" = 'legacy:' || "id"::text,
    "request_hash" = md5('legacy:' || "id"::text) || md5('legacy:hash:' || "id"::text);

ALTER TABLE "pay_organization_entitlements"
  ALTER COLUMN "idempotency_key" SET NOT NULL,
  ALTER COLUMN "request_hash" SET NOT NULL;
-- PrismaUnsupportedEnd

CREATE UNIQUE INDEX "pay_organization_entitlements_organization_id_environment_i_key"
  ON "pay_organization_entitlements"("organization_id", "environment", "idempotency_key");
CREATE UNIQUE INDEX "pay_organization_entitlements_organization_id_environment_v_key"
  ON "pay_organization_entitlements"("organization_id", "environment", "method_capability_id", "version");
