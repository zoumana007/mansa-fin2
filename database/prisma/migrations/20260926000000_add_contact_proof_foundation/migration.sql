CREATE TYPE "ContactProofType" AS ENUM ('PHONE', 'EMAIL');
CREATE TYPE "ContactProofStatus" AS ENUM ('ACTIVE', 'SUPERSEDED', 'REVOKED', 'EXPIRED', 'COMPROMISED');
CREATE TYPE "ContactProofStrength" AS ENUM ('CONTACT_OWNERSHIP_BASIC', 'CONTACT_OWNERSHIP_RECENT', 'CONTACT_CHANGE_STRONG', 'RECOVERY_CONTACT_PROOF', 'PROFESSIONAL_INVITE_PROOF');

CREATE TABLE "contact_proofs" (
  "id" UUID NOT NULL, "user_id" UUID NOT NULL, "contact_type" "ContactProofType" NOT NULL,
  "contact_hash" CHAR(64) NOT NULL, "masked_contact" VARCHAR(320) NOT NULL, "country_code" CHAR(2),
  "verification_challenge_id" UUID, "verification_purpose" VARCHAR(80) NOT NULL,
  "proof_strength" "ContactProofStrength" NOT NULL, "policy_version" VARCHAR(100) NOT NULL,
  "application" VARCHAR(80) NOT NULL, "risk_decision_reference" VARCHAR(100),
  "status" "ContactProofStatus" NOT NULL DEFAULT 'ACTIVE', "valid_until" TIMESTAMPTZ(6),
  "verified_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "contact_proofs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "contact_proofs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "contact_proof_audit" (
  "id" UUID NOT NULL, "contact_proof_id" UUID NOT NULL, "actor_user_id" UUID,
  "action" VARCHAR(150) NOT NULL, "details" JSONB, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "contact_proof_audit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "contact_proof_audit_contact_proof_id_fkey" FOREIGN KEY ("contact_proof_id") REFERENCES "contact_proofs"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "contact_proof_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "contact_proofs_verification_challenge_id_key" ON "contact_proofs"("verification_challenge_id");
CREATE UNIQUE INDEX "contact_proofs_one_active_contact_key" ON "contact_proofs"("contact_type", "contact_hash") WHERE "status" = 'ACTIVE';
CREATE INDEX "contact_proofs_user_id_contact_type_status_idx" ON "contact_proofs"("user_id", "contact_type", "status");
CREATE INDEX "contact_proofs_contact_hash_contact_type_status_idx" ON "contact_proofs"("contact_hash", "contact_type", "status");
CREATE INDEX "contact_proof_audit_contact_proof_id_created_at_idx" ON "contact_proof_audit"("contact_proof_id", "created_at");
CREATE INDEX "contact_proof_audit_actor_user_id_created_at_idx" ON "contact_proof_audit"("actor_user_id", "created_at");
CREATE TRIGGER contact_proof_audit_immutable BEFORE UPDATE OR DELETE ON "contact_proof_audit" FOR EACH ROW EXECUTE FUNCTION protect_wallet_audit();
