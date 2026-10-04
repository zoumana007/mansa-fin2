CREATE TYPE "TontineDecisionVoteChoice" AS ENUM ('APPROVE', 'REJECT', 'ABSTAIN');
CREATE TABLE "tontine_decision_votes" (
  "id" UUID NOT NULL,
  "decision_id" UUID NOT NULL,
  "voter_user_id" UUID NOT NULL,
  "choice" "TontineDecisionVoteChoice" NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_decision_votes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_decision_votes_decision_id_voter_user_id_key" ON "tontine_decision_votes"("decision_id", "voter_user_id");
CREATE INDEX "tontine_decision_votes_voter_user_id_created_at_idx" ON "tontine_decision_votes"("voter_user_id", "created_at");
ALTER TABLE "tontine_decision_votes" ADD CONSTRAINT "tontine_decision_votes_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "tontine_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_decision_votes" ADD CONSTRAINT "tontine_decision_votes_voter_user_id_fkey" FOREIGN KEY ("voter_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
