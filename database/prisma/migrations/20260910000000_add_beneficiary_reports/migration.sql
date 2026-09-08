CREATE TYPE "ClientBeneficiaryReportStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED');
CREATE TABLE "client_beneficiary_reports" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "beneficiary_id" UUID NOT NULL,
  "reporter_user_id" UUID NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "status" "ClientBeneficiaryReportStatus" NOT NULL DEFAULT 'OPEN',
  "resolution_note" VARCHAR(1000),
  "assigned_to_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_beneficiary_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_beneficiary_reports_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "client_beneficiary_reports_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "client_beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_beneficiary_reports_reporter_user_id_fkey" FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_beneficiary_reports_assigned_to_user_id_fkey" FOREIGN KEY ("assigned_to_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "client_beneficiary_reports_reporter_user_id_created_at_idx" ON "client_beneficiary_reports"("reporter_user_id", "created_at");
CREATE INDEX "client_beneficiary_reports_status_created_at_idx" ON "client_beneficiary_reports"("status", "created_at");
