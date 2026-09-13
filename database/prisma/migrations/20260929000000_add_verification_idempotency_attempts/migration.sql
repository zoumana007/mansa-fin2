CREATE TYPE "VerificationAttemptResult" AS ENUM ('VERIFIED', 'INVALID', 'EXPIRED', 'LOCKED', 'ALREADY_VERIFIED');
CREATE TYPE "VerificationSubmissionSource" AS ENUM ('OS_AUTOFILL', 'ANDROID_RETRIEVAL', 'KEYBOARD_SUGGESTION', 'PASTE', 'MANUAL_ENTRY', 'UNKNOWN');

ALTER TABLE "verification_challenges" ADD COLUMN "client_request_id" VARCHAR(100);
ALTER TABLE "verification_challenges" ADD COLUMN "request_fingerprint" CHAR(64);
CREATE UNIQUE INDEX "verification_challenges_user_id_application_purpose_client_request_id_key" ON "verification_challenges"("user_id", "application", "purpose", "client_request_id");

CREATE TABLE "verification_attempts" (
  "id" UUID NOT NULL,
  "verification_challenge_id" UUID NOT NULL,
  "verification_request_id" VARCHAR(100) NOT NULL,
  "result" "VerificationAttemptResult" NOT NULL,
  "source" "VerificationSubmissionSource" NOT NULL DEFAULT 'UNKNOWN',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "verification_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "verification_attempts_verification_challenge_id_fkey" FOREIGN KEY ("verification_challenge_id") REFERENCES "verification_challenges"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "verification_attempts_verification_challenge_id_verification_request_id_key" ON "verification_attempts"("verification_challenge_id", "verification_request_id");
CREATE INDEX "verification_attempts_verification_challenge_id_created_at_idx" ON "verification_attempts"("verification_challenge_id", "created_at");
