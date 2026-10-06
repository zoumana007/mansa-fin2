CREATE TABLE "tontine_dispute_evidence" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "dispute_id" UUID NOT NULL,
  "submitted_by_user_id" UUID NOT NULL,
  "financial_document_id" UUID NOT NULL,
  "description" VARCHAR(1000),
  "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tontine_dispute_evidence_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_dispute_evidence_public_reference_key" ON "tontine_dispute_evidence"("public_reference");
CREATE UNIQUE INDEX "tontine_dispute_evidence_dispute_id_financial_document_id_key" ON "tontine_dispute_evidence"("dispute_id", "financial_document_id");
CREATE INDEX "tontine_dispute_evidence_dispute_id_submitted_at_idx" ON "tontine_dispute_evidence"("dispute_id", "submitted_at");
CREATE INDEX "tontine_dispute_evidence_submitted_by_user_id_submitted_at_idx" ON "tontine_dispute_evidence"("submitted_by_user_id", "submitted_at");
ALTER TABLE "tontine_dispute_evidence" ADD CONSTRAINT "tontine_dispute_evidence_dispute_id_fkey" FOREIGN KEY ("dispute_id") REFERENCES "tontine_disputes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_dispute_evidence" ADD CONSTRAINT "tontine_dispute_evidence_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_dispute_evidence" ADD CONSTRAINT "tontine_dispute_evidence_financial_document_id_fkey" FOREIGN KEY ("financial_document_id") REFERENCES "financial_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
