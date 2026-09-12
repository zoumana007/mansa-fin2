CREATE TYPE "VerificationChallengeChannel" AS ENUM ('SMS', 'WHATSAPP', 'EMAIL_OTP', 'EMAIL_MAGIC_LINK');
CREATE TYPE "VerificationChallengeStatus" AS ENUM ('PENDING', 'VERIFIED', 'EXPIRED', 'CANCELLED', 'BLOCKED', 'SUPERSEDED');
CREATE TYPE "VerificationDeliveryStatus" AS ENUM ('REQUESTED', 'SENT', 'DELIVERED', 'FAILED');

CREATE TABLE "verification_challenges" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "contact_type" "ContactProofType" NOT NULL,
  "contact_hash" CHAR(64) NOT NULL,
  "masked_contact" VARCHAR(320) NOT NULL,
  "country_code" CHAR(2),
  "purpose" VARCHAR(80) NOT NULL,
  "application" VARCHAR(80) NOT NULL,
  "policy_version" VARCHAR(100) NOT NULL,
  "channel" "VerificationChallengeChannel" NOT NULL,
  "challenge_hash" CHAR(64) NOT NULL,
  "status" "VerificationChallengeStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 5,
  "resend_count" INTEGER NOT NULL DEFAULT 0,
  "max_resends" INTEGER NOT NULL DEFAULT 3,
  "resend_available_at" TIMESTAMPTZ(6) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "verified_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "verification_challenges_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "verification_challenges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "verification_delivery_attempts" (
  "id" UUID NOT NULL,
  "verification_challenge_id" UUID NOT NULL,
  "channel" "VerificationChallengeChannel" NOT NULL,
  "status" "VerificationDeliveryStatus" NOT NULL DEFAULT 'REQUESTED',
  "provider_reference_hash" CHAR(64),
  "error_code" VARCHAR(100),
  "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(6),
  CONSTRAINT "verification_delivery_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "verification_delivery_attempts_verification_challenge_id_fkey" FOREIGN KEY ("verification_challenge_id") REFERENCES "verification_challenges"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE "contact_proofs" ADD CONSTRAINT "contact_proofs_verification_challenge_id_fkey" FOREIGN KEY ("verification_challenge_id") REFERENCES "verification_challenges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "verification_challenges_user_id_purpose_status_expires_at_idx" ON "verification_challenges"("user_id", "purpose", "status", "expires_at");
CREATE INDEX "verification_challenges_contact_hash_contact_type_purpose_application_status_expires_at_idx" ON "verification_challenges"("contact_hash", "contact_type", "purpose", "application", "status", "expires_at");
CREATE INDEX "verification_delivery_attempts_verification_challenge_id_requested_at_idx" ON "verification_delivery_attempts"("verification_challenge_id", "requested_at");

ALTER TABLE "verification_challenges" ADD CONSTRAINT "verification_challenges_attempts_check" CHECK ("attempts" >= 0 AND "max_attempts" > 0 AND "attempts" <= "max_attempts");
ALTER TABLE "verification_challenges" ADD CONSTRAINT "verification_challenges_resends_check" CHECK ("resend_count" >= 0 AND "max_resends" >= 0 AND "resend_count" <= "max_resends");
ALTER TABLE "verification_challenges" ADD CONSTRAINT "verification_challenges_expiry_check" CHECK ("expires_at" > "created_at" AND "resend_available_at" >= "created_at");
ALTER TABLE "verification_challenges" ADD CONSTRAINT "verification_challenges_verified_at_check" CHECK ("verified_at" IS NULL OR "verified_at" >= "created_at");
ALTER TABLE "verification_delivery_attempts" ADD CONSTRAINT "verification_delivery_attempts_completed_at_check" CHECK ("completed_at" IS NULL OR "completed_at" >= "requested_at");
