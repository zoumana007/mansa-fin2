ALTER TABLE "tontine_rounds"
  ADD COLUMN "beneficiary_participation_share_id" UUID,
  ADD CONSTRAINT "tontine_rounds_beneficiary_participation_share_id_fkey"
    FOREIGN KEY ("beneficiary_participation_share_id") REFERENCES "tontine_participation_shares"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "tontine_rounds_beneficiary_participation_share_id_idx"
  ON "tontine_rounds"("beneficiary_participation_share_id");
