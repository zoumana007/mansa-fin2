CREATE TYPE "TontineParticipationShareStatus" AS ENUM ('PENDING_ACCEPTANCE', 'ACTIVE', 'CANCELLED');
CREATE TYPE "TontineParticipationSharePayoutMode" AS ENUM ('INDIVIDUAL', 'SHARED');

CREATE TABLE "tontine_participation_shares" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "tontine_id" UUID NOT NULL,
  "share_number" INTEGER NOT NULL,
  "payout_mode" "TontineParticipationSharePayoutMode" NOT NULL,
  "status" "TontineParticipationShareStatus" NOT NULL DEFAULT 'PENDING_ACCEPTANCE',
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_participation_shares_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tontine_participation_shares_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "tontine_participation_shares_tontine_id_share_number_key" UNIQUE ("tontine_id", "share_number"),
  CONSTRAINT "tontine_participation_shares_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tontine_participation_shares_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "tontine_participation_shares_tontine_id_status_idx" ON "tontine_participation_shares"("tontine_id", "status");

CREATE TABLE "tontine_participation_share_holders" (
  "id" UUID NOT NULL,
  "share_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "allocation_bps" INTEGER NOT NULL,
  "accepted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tontine_participation_share_holders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tontine_participation_share_holders_share_id_member_id_key" UNIQUE ("share_id", "member_id"),
  CONSTRAINT "tontine_participation_share_holders_share_id_fkey" FOREIGN KEY ("share_id") REFERENCES "tontine_participation_shares"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tontine_participation_share_holders_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "tontine_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "tontine_participation_share_holders_member_id_accepted_at_idx" ON "tontine_participation_share_holders"("member_id", "accepted_at");
