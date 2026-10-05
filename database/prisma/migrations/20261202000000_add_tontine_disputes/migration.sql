CREATE TYPE "TontineDisputeType" AS ENUM ('CONTRIBUTION_CONTESTED', 'LATE_STATUS_CONTESTED', 'ROTATION_ORDER_CONTESTED', 'REPLACEMENT_CONTESTED', 'PAYOUT_NOT_RECEIVED', 'AMOUNT_ERROR', 'SUSPECTED_FRAUD', 'EARLY_CLOSURE', 'OTHER_ALLOWED');
CREATE TYPE "TontineDisputeStatus" AS ENUM ('OPEN', 'TRIAGED', 'EVIDENCE_REQUESTED', 'UNDER_REVIEW', 'RESOLVED', 'APPEAL_ALLOWED', 'FINAL');
CREATE TABLE "tontine_disputes" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "tontine_id" UUID NOT NULL,
  "opened_by_user_id" UUID NOT NULL,
  "type" "TontineDisputeType" NOT NULL,
  "status" "TontineDisputeStatus" NOT NULL DEFAULT 'OPEN',
  "subject_reference" VARCHAR(150),
  "reason" VARCHAR(1000) NOT NULL,
  "opened_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMPTZ(6),
  CONSTRAINT "tontine_disputes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_disputes_public_reference_key" ON "tontine_disputes"("public_reference");
CREATE INDEX "tontine_disputes_tontine_id_status_opened_at_idx" ON "tontine_disputes"("tontine_id", "status", "opened_at");
CREATE INDEX "tontine_disputes_opened_by_user_id_opened_at_idx" ON "tontine_disputes"("opened_by_user_id", "opened_at");
ALTER TABLE "tontine_disputes" ADD CONSTRAINT "tontine_disputes_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_disputes" ADD CONSTRAINT "tontine_disputes_opened_by_user_id_fkey" FOREIGN KEY ("opened_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
