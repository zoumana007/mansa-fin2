-- Immutable, country-scoped Mansa+ content snapshots. The application validates
-- sections through a closed registry before returning them to mobile clients.
CREATE TYPE "MansaPlusSnapshotStatus" AS ENUM (
  'DRAFT',
  'CONTENT_REVIEW',
  'RULE_VALIDATION',
  'LINK_VALIDATION',
  'PREVIEW',
  'SCHEDULED',
  'PUBLISHED',
  'SUPERSEDED',
  'ROLLED_BACK',
  'EXPIRED',
  'DISABLED'
);

CREATE TABLE "mansa_plus_experience_snapshots" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "version" INTEGER NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "legal_entity_id" VARCHAR(100),
  "app_surface" VARCHAR(80) NOT NULL DEFAULT 'CLIENT_MOBILE',
  "locale" VARCHAR(35) NOT NULL,
  "segment_key" VARCHAR(120),
  "plan_key" VARCHAR(120),
  "valid_from" TIMESTAMPTZ(6) NOT NULL,
  "valid_until" TIMESTAMPTZ(6),
  "published_at" TIMESTAMPTZ(6),
  "published_by_user_id" UUID,
  "schema_version" INTEGER NOT NULL DEFAULT 1,
  "content_hash" VARCHAR(128) NOT NULL,
  "assets_manifest_version" VARCHAR(80) NOT NULL,
  "eligibility_policy_version" VARCHAR(80) NOT NULL,
  "status" "MansaPlusSnapshotStatus" NOT NULL DEFAULT 'DRAFT',
  "sections" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "mansa_plus_experience_snapshots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mansa_plus_experience_snapshots_published_by_user_id_fkey"
    FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "mansa_plus_snapshots_country_locale_surface_version_key"
  ON "mansa_plus_experience_snapshots"("country_code", "locale", "app_surface", "version");
CREATE INDEX "mansa_plus_experience_snapshots_status_country_code_locale_app_surface_valid_from_valid_until_idx"
  ON "mansa_plus_experience_snapshots"("status", "country_code", "locale", "app_surface", "valid_from", "valid_until");
CREATE INDEX "mansa_plus_experience_snapshots_published_by_user_id_published_at_idx"
  ON "mansa_plus_experience_snapshots"("published_by_user_id", "published_at");
