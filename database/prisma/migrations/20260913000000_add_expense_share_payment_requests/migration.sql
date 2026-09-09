ALTER TABLE "expense_share_participants" ADD COLUMN "payment_request_public_reference" VARCHAR(50);
CREATE UNIQUE INDEX "expense_share_participants_payment_request_public_reference_key" ON "expense_share_participants"("payment_request_public_reference");
