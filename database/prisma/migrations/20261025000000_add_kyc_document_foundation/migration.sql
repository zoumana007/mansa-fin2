CREATE TYPE "KycDocumentKind" AS ENUM ('IDENTITY_FRONT', 'IDENTITY_BACK', 'PASSPORT', 'PROOF_OF_ADDRESS', 'SELFIE', 'LIVENESS_VIDEO', 'OTHER');
CREATE TYPE "KycDocumentStatus" AS ENUM ('CAPTURED', 'SUBMITTED', 'UNDER_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'REMOVED');

CREATE TABLE "kyc_documents" (
  "id" UUID NOT NULL,
  "profile_id" UUID NOT NULL,
  "kind" "KycDocumentKind" NOT NULL,
  "status" "KycDocumentStatus" NOT NULL DEFAULT 'CAPTURED',
  "country_code" CHAR(2) NOT NULL,
  "storage_key" VARCHAR(500) NOT NULL,
  "content_hash" CHAR(64) NOT NULL,
  "content_type" VARCHAR(100) NOT NULL,
  "byte_size" BIGINT NOT NULL,
  "captured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submitted_at" TIMESTAMPTZ(6),
  "reviewed_at" TIMESTAMPTZ(6),
  "expires_at" TIMESTAMPTZ(6),
  "review_reason" VARCHAR(500),
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "kyc_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "kyc_documents_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "kyc_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "kyc_documents_storage_key_key" ON "kyc_documents"("storage_key");
CREATE INDEX "kyc_documents_profile_id_kind_status_idx" ON "kyc_documents"("profile_id", "kind", "status");
CREATE INDEX "kyc_documents_status_updated_at_idx" ON "kyc_documents"("status", "updated_at");

CREATE TABLE "kyc_document_audit" (
  "id" UUID NOT NULL,
  "document_id" UUID NOT NULL,
  "actor_user_id" UUID,
  "action" VARCHAR(150) NOT NULL,
  "reason" VARCHAR(500),
  "details" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "kyc_document_audit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "kyc_document_audit_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "kyc_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "kyc_document_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "kyc_document_audit_document_id_created_at_idx" ON "kyc_document_audit"("document_id", "created_at");
CREATE INDEX "kyc_document_audit_actor_user_id_created_at_idx" ON "kyc_document_audit"("actor_user_id", "created_at");
