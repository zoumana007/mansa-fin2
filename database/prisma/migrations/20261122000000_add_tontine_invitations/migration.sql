CREATE TYPE "TontineInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');

CREATE TABLE "tontine_invitations" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "tontine_id" UUID NOT NULL,
  "invited_by_user_id" UUID NOT NULL,
  "recipient_user_id" UUID NOT NULL,
  "status" "TontineInvitationStatus" NOT NULL DEFAULT 'PENDING',
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "accepted_at" TIMESTAMPTZ(6),
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tontine_invitations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_invitations_public_reference_key" ON "tontine_invitations"("public_reference");
CREATE UNIQUE INDEX "tontine_invitations_tontine_id_recipient_user_id_key" ON "tontine_invitations"("tontine_id", "recipient_user_id");
CREATE INDEX "tontine_invitations_recipient_user_id_status_expires_at_idx" ON "tontine_invitations"("recipient_user_id", "status", "expires_at");
ALTER TABLE "tontine_invitations" ADD CONSTRAINT "tontine_invitations_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_invitations" ADD CONSTRAINT "tontine_invitations_invited_by_user_id_fkey" FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_invitations" ADD CONSTRAINT "tontine_invitations_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
