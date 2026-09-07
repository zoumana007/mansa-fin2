-- The default preserves existing customer sessions while privileged routes remain fail-closed.
CREATE TYPE "AuthenticationAssuranceLevel" AS ENUM ('PASSWORD', 'MFA', 'PHISHING_RESISTANT');

ALTER TABLE "user_sessions"
ADD COLUMN "authentication_assurance" "AuthenticationAssuranceLevel" NOT NULL DEFAULT 'PASSWORD',
ADD COLUMN "mfa_verified_at" TIMESTAMPTZ(6);
