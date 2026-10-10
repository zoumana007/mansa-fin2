CREATE TYPE "TontineIncidentDocumentStatus" AS ENUM ('PENDING_UPLOAD', 'UPLOADED', 'ATTACHED');
CREATE TABLE "tontine_incident_documents" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "incident_id" UUID NOT NULL,
  "uploaded_by_user_id" UUID NOT NULL,
  "status" "TontineIncidentDocumentStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
  "storage_key" VARCHAR(500) NOT NULL,
  "content_hash" CHAR(64) NOT NULL,
  "content_type" VARCHAR(100) NOT NULL,
  "byte_size" BIGINT NOT NULL,
  "upload_expires_at" TIMESTAMPTZ(6) NOT NULL,
  "confirmed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_incident_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tontine_incident_documents_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "tontine_member_incidents"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tontine_incident_documents_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tontine_incident_document_integrity_check" CHECK ("content_hash" ~ '^[a-f0-9]{64}$' AND "byte_size" BETWEEN 1 AND 10485760 AND "content_type" IN ('application/pdf', 'image/jpeg', 'image/png')),
  CONSTRAINT "tontine_incident_document_confirmation_check" CHECK (("status" = 'PENDING_UPLOAD' AND "confirmed_at" IS NULL) OR ("status" IN ('UPLOADED', 'ATTACHED') AND "confirmed_at" IS NOT NULL))
);
CREATE UNIQUE INDEX "tontine_incident_documents_public_reference_key" ON "tontine_incident_documents"("public_reference");
CREATE UNIQUE INDEX "tontine_incident_documents_storage_key_key" ON "tontine_incident_documents"("storage_key");
CREATE INDEX "tontine_incident_documents_actor_status_idx" ON "tontine_incident_documents"("incident_id", "uploaded_by_user_id", "status");
ALTER TABLE "tontine_member_incident_evidence" ADD COLUMN "document_id" UUID;
ALTER TABLE "tontine_member_incident_evidence" ADD CONSTRAINT "tontine_member_incident_evidence_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "tontine_incident_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
