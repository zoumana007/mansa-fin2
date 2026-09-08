-- CreateEnum
CREATE TYPE "ConsentStatus" AS ENUM ('GRANTED', 'DENIED', 'WITHDRAWN', 'EXPIRED', 'NOT_REQUIRED');

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "purpose" VARCHAR(80) NOT NULL,
    "policy_version" VARCHAR(100) NOT NULL,
    "status" "ConsentStatus" NOT NULL DEFAULT 'GRANTED',
    "captured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMPTZ(6),
    "channel" VARCHAR(50) NOT NULL,
    "locale" VARCHAR(15) NOT NULL,
    "source_device_id" UUID,
    "proof_reference" VARCHAR(150),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "consent_records_subject_id_purpose_policy_version_key" ON "consent_records"("subject_id", "purpose", "policy_version");
CREATE INDEX "consent_records_subject_id_purpose_status_captured_at_idx" ON "consent_records"("subject_id", "purpose", "status", "captured_at");
CREATE INDEX "consent_records_country_code_purpose_status_idx" ON "consent_records"("country_code", "purpose", "status");

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
