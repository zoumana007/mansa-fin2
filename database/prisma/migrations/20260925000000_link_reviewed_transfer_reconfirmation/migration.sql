ALTER TABLE "transfers"
  ADD COLUMN "reviewed_transfer_id" UUID;

CREATE UNIQUE INDEX "transfers_reviewed_transfer_id_key"
  ON "transfers"("reviewed_transfer_id");

ALTER TABLE "transfers"
  ADD CONSTRAINT "transfers_reviewed_transfer_id_fkey"
  FOREIGN KEY ("reviewed_transfer_id") REFERENCES "transfers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
