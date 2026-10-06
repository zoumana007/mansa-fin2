CREATE TYPE "TontineMemberIncidentType" AS ENUM ('DEATH', 'INCAPACITY');
CREATE TYPE "TontineMemberIncidentStatus" AS ENUM ('REPORTED', 'EVIDENCE_REQUIRED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CLOSED');

CREATE TABLE "tontine_member_incidents" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "tontine_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "reported_by_user_id" UUID NOT NULL,
  "type" "TontineMemberIncidentType" NOT NULL,
  "status" "TontineMemberIncidentStatus" NOT NULL DEFAULT 'REPORTED',
  "reason" VARCHAR(1000) NOT NULL,
  "policy_snapshot" JSONB NOT NULL,
  "reported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_member_incidents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tontine_member_incidents_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "tontine_member_incidents_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tontine_member_incidents_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "tontine_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tontine_member_incidents_reported_by_user_id_fkey" FOREIGN KEY ("reported_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "tontine_member_incidents_tontine_id_status_reported_at_idx" ON "tontine_member_incidents"("tontine_id", "status", "reported_at");
CREATE INDEX "tontine_member_incidents_member_id_status_idx" ON "tontine_member_incidents"("member_id", "status");
