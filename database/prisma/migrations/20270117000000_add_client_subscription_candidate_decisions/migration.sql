CREATE TYPE "ClientSubscriptionCandidateDecisionStatus" AS ENUM ('CONFIRMED', 'IGNORED');

CREATE TABLE "client_subscription_candidate_decisions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "owner_user_id" UUID NOT NULL,
  "merchant_id" UUID NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "decision" "ClientSubscriptionCandidateDecisionStatus" NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "client_subscription_candidate_decisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_sub_candidate_decisions_owner_merchant_currency_key"
    UNIQUE ("owner_user_id", "merchant_id", "currency_code"),
  CONSTRAINT "client_subscription_candidate_decisions_owner_user_id_fkey"
    FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_subscription_candidate_decisions_currency_code_check"
    CHECK ("currency_code" = upper("currency_code"))
);

CREATE INDEX "client_sub_candidate_decisions_owner_decision_updated_at_idx"
  ON "client_subscription_candidate_decisions"("owner_user_id", "decision", "updated_at");
