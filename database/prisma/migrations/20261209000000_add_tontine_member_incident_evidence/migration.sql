CREATE TABLE "tontine_member_incident_evidence" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "incident_id" UUID NOT NULL,
  "submitted_by_user_id" UUID NOT NULL,
  "secure_document_reference" VARCHAR(150) NOT NULL,
  "description" VARCHAR(1000),
  "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tontine_member_incident_evidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tontine_member_incident_evidence_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "tontine_member_incident_evidence_incident_id_secure_document_reference_key" UNIQUE ("incident_id", "secure_document_reference"),
  CONSTRAINT "tontine_member_incident_evidence_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "tontine_member_incidents"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tontine_member_incident_evidence_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "tontine_member_incident_evidence_incident_id_submitted_at_idx" ON "tontine_member_incident_evidence"("incident_id", "submitted_at");
