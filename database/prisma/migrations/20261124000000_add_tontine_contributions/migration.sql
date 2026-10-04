CREATE TYPE "TontineContributionStatus" AS ENUM (
  'EXPECTED', 'INITIATED', 'PENDING_PAYMENT', 'AUTHORIZED', 'CONFIRMED', 'FAILED',
  'LATE', 'GRACE_PERIOD', 'WAIVED_BY_POLICY', 'REFUND_PENDING', 'REFUNDED',
  'REVERSED', 'CHARGEBACK', 'UNDER_REVIEW'
);

CREATE TABLE "tontine_contributions" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "tontine_id" UUID NOT NULL,
  "round_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "amount_base" BIGINT NOT NULL,
  "fee_amount" BIGINT NOT NULL DEFAULT 0,
  "tax_amount" BIGINT NOT NULL DEFAULT 0,
  "amount_due" BIGINT NOT NULL,
  "status" "TontineContributionStatus" NOT NULL DEFAULT 'EXPECTED',
  "payment_intent_reference" VARCHAR(100),
  "ledger_transaction_id" UUID,
  "idempotency_key" VARCHAR(150),
  "due_at" TIMESTAMPTZ(6) NOT NULL,
  "confirmed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_contributions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tontine_contributions_public_reference_key" ON "tontine_contributions"("public_reference");
CREATE UNIQUE INDEX "tontine_contributions_round_id_member_id_key" ON "tontine_contributions"("round_id", "member_id");
CREATE UNIQUE INDEX "tontine_contributions_tontine_id_member_id_idempotency_key_key" ON "tontine_contributions"("tontine_id", "member_id", "idempotency_key");
CREATE INDEX "tontine_contributions_member_id_status_due_at_idx" ON "tontine_contributions"("member_id", "status", "due_at");
CREATE INDEX "tontine_contributions_tontine_id_status_due_at_idx" ON "tontine_contributions"("tontine_id", "status", "due_at");

ALTER TABLE "tontine_contributions" ADD CONSTRAINT "tontine_contributions_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_contributions" ADD CONSTRAINT "tontine_contributions_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "tontine_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_contributions" ADD CONSTRAINT "tontine_contributions_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "tontine_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
