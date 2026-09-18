CREATE TYPE "PrivacyRequestType" AS ENUM (
  'ACCESS', 'RECTIFICATION', 'ERASURE', 'RESTRICTION', 'OBJECTION', 'PORTABILITY',
  'WITHDRAWAL', 'AUTOMATED_DECISION_CONTEST', 'COMPLAINT'
);
CREATE TYPE "PrivacyRequestStatus" AS ENUM (
  'VERIFIED', 'IN_REVIEW', 'APPROVED', 'PARTIALLY_FULFILLED', 'COMPLETED', 'REJECTED', 'CANCELLED'
);

CREATE TABLE "privacy_requests" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "subject_user_id" UUID NOT NULL,
  "type" "PrivacyRequestType" NOT NULL,
  "status" "PrivacyRequestStatus" NOT NULL DEFAULT 'VERIFIED',
  "description" VARCHAR(2000) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "idempotency_key" VARCHAR(150) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "identity_verified_at" TIMESTAMPTZ(6) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "cancelled_at" TIMESTAMPTZ(6),
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "privacy_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "privacy_requests_description_nonempty" CHECK (length(btrim("description")) >= 10),
  CONSTRAINT "privacy_requests_request_hash_format" CHECK ("request_hash" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "privacy_requests_version_positive" CHECK ("version" > 0),
  CONSTRAINT "privacy_requests_terminal_timestamps" CHECK (
    ("status" = 'CANCELLED' AND "cancelled_at" IS NOT NULL AND "completed_at" IS NULL)
    OR ("status" = 'COMPLETED' AND "completed_at" IS NOT NULL AND "cancelled_at" IS NULL)
    OR ("status" NOT IN ('CANCELLED', 'COMPLETED') AND "cancelled_at" IS NULL AND "completed_at" IS NULL)
  )
);

CREATE TABLE "privacy_request_audits" (
  "id" UUID NOT NULL,
  "request_id" UUID NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "action" VARCHAR(80) NOT NULL,
  "from_status" "PrivacyRequestStatus",
  "to_status" "PrivacyRequestStatus" NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "privacy_request_audits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "privacy_requests_public_reference_key" ON "privacy_requests"("public_reference");
CREATE UNIQUE INDEX "privacy_requests_subject_user_id_idempotency_key_key" ON "privacy_requests"("subject_user_id", "idempotency_key");
CREATE INDEX "privacy_requests_subject_user_id_created_at_idx" ON "privacy_requests"("subject_user_id", "created_at");
CREATE INDEX "privacy_requests_status_country_code_environment_created_at_idx" ON "privacy_requests"("status", "country_code", "environment", "created_at");
CREATE INDEX "privacy_request_audits_request_id_created_at_idx" ON "privacy_request_audits"("request_id", "created_at");
CREATE INDEX "privacy_request_audits_actor_user_id_created_at_idx" ON "privacy_request_audits"("actor_user_id", "created_at");

ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_subject_user_id_fkey"
  FOREIGN KEY ("subject_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "privacy_request_audits" ADD CONSTRAINT "privacy_request_audits_request_id_fkey"
  FOREIGN KEY ("request_id") REFERENCES "privacy_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "privacy_request_audits" ADD CONSTRAINT "privacy_request_audits_actor_user_id_fkey"
  FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION prevent_privacy_request_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'privacy request audit is immutable';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER privacy_request_audit_immutable
  BEFORE UPDATE OR DELETE ON "privacy_request_audits"
  FOR EACH ROW EXECUTE FUNCTION prevent_privacy_request_audit_mutation();
