CREATE TYPE "TontineExitRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TABLE "tontine_exit_requests" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "tontine_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "status" "TontineExitRequestStatus" NOT NULL DEFAULT 'PENDING',
  "reason" VARCHAR(500) NOT NULL,
  "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMPTZ(6),
  CONSTRAINT "tontine_exit_requests_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_exit_requests_public_reference_key" ON "tontine_exit_requests"("public_reference");
CREATE INDEX "tontine_exit_requests_tontine_id_status_requested_at_idx" ON "tontine_exit_requests"("tontine_id", "status", "requested_at");
CREATE INDEX "tontine_exit_requests_member_id_status_idx" ON "tontine_exit_requests"("member_id", "status");
ALTER TABLE "tontine_exit_requests" ADD CONSTRAINT "tontine_exit_requests_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_exit_requests" ADD CONSTRAINT "tontine_exit_requests_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "tontine_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
