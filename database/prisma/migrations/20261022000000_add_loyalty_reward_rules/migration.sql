-- Reward rules are additive and are deliberately separated from the monetary Ledger.
-- Cashback requires its own funded, Ledger-linked workflow before it can be granted.
CREATE TYPE "LoyaltyRewardRuleStatus" AS ENUM ('DRAFT', 'REVIEW', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ARCHIVED');
CREATE TYPE "LoyaltyRewardEventStatus" AS ENUM ('EVALUATED', 'GRANTED', 'REVERSED', 'BLOCKED');

CREATE TABLE "loyalty_reward_rules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "program_id" UUID NOT NULL,
  "code" VARCHAR(100) NOT NULL,
  "status" "LoyaltyRewardRuleStatus" NOT NULL DEFAULT 'DRAFT',
  "priority" INTEGER NOT NULL DEFAULT 0,
  "stackable" BOOLEAN NOT NULL DEFAULT false,
  "created_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_reward_rules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_reward_rule_versions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "rule_id" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "status" "LoyaltyRewardRuleStatus" NOT NULL DEFAULT 'DRAFT',
  "conditions" JSONB NOT NULL,
  "formula" JSONB NOT NULL,
  "maximum_points" BIGINT,
  "valid_from" TIMESTAMPTZ(6),
  "valid_until" TIMESTAMPTZ(6),
  "reason" VARCHAR(500) NOT NULL,
  "created_by_user_id" UUID,
  "reviewed_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_reward_rule_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "loyalty_reward_rule_versions_validity_check" CHECK ("valid_until" IS NULL OR "valid_from" IS NULL OR "valid_until" > "valid_from")
);

CREATE TABLE "loyalty_reward_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "program_id" UUID NOT NULL,
  "rule_version_id" UUID NOT NULL,
  "membership_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "source_reference" VARCHAR(160) NOT NULL,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "status" "LoyaltyRewardEventStatus" NOT NULL DEFAULT 'EVALUATED',
  "evaluation" JSONB NOT NULL,
  "evaluated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "granted_at" TIMESTAMPTZ(6),
  "reversed_at" TIMESTAMPTZ(6),
  CONSTRAINT "loyalty_reward_events_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "loyalty_point_ledger_entries" ADD COLUMN "reward_event_id" UUID;

CREATE UNIQUE INDEX "loyalty_reward_rules_program_id_code_key" ON "loyalty_reward_rules"("program_id", "code");
CREATE INDEX "loyalty_reward_rules_program_id_status_priority_idx" ON "loyalty_reward_rules"("program_id", "status", "priority");
CREATE UNIQUE INDEX "loyalty_reward_rule_versions_rule_id_version_key" ON "loyalty_reward_rule_versions"("rule_id", "version");
CREATE INDEX "loyalty_reward_rule_versions_rule_id_status_valid_from_valid_until_idx" ON "loyalty_reward_rule_versions"("rule_id", "status", "valid_from", "valid_until");
CREATE UNIQUE INDEX "loyalty_reward_events_program_id_rule_version_id_source_reference_user_id_key" ON "loyalty_reward_events"("program_id", "rule_version_id", "source_reference", "user_id");
CREATE UNIQUE INDEX "loyalty_reward_events_program_id_idempotency_key_key" ON "loyalty_reward_events"("program_id", "idempotency_key");
CREATE INDEX "loyalty_reward_events_membership_id_evaluated_at_idx" ON "loyalty_reward_events"("membership_id", "evaluated_at");
CREATE INDEX "loyalty_reward_events_user_id_source_reference_idx" ON "loyalty_reward_events"("user_id", "source_reference");

ALTER TABLE "loyalty_reward_rules" ADD CONSTRAINT "loyalty_reward_rules_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "loyalty_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_reward_rule_versions" ADD CONSTRAINT "loyalty_reward_rule_versions_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "loyalty_reward_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_reward_events" ADD CONSTRAINT "loyalty_reward_events_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "loyalty_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_reward_events" ADD CONSTRAINT "loyalty_reward_events_rule_version_id_fkey" FOREIGN KEY ("rule_version_id") REFERENCES "loyalty_reward_rule_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_reward_events" ADD CONSTRAINT "loyalty_reward_events_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "loyalty_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_reward_events" ADD CONSTRAINT "loyalty_reward_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_point_ledger_entries" ADD CONSTRAINT "loyalty_point_ledger_entries_reward_event_id_fkey" FOREIGN KEY ("reward_event_id") REFERENCES "loyalty_reward_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('72ce750c-b5e2-4a45-8000-000000000108', 'loyalty.rule.read', 'Lire les règles de récompense', true),
  ('72ce750c-b5e2-4a45-8000-000000000109', 'loyalty.rule.create', 'Créer un brouillon de règle de récompense', true),
  ('72ce750c-b5e2-4a45-8000-000000000110', 'loyalty.rule.update', 'Modifier un brouillon de règle de récompense', true),
  ('72ce750c-b5e2-4a45-8000-000000000111', 'loyalty.rule.review', 'Revoir ou activer une règle de récompense', true),
  ('72ce750c-b5e2-4a45-8000-000000000112', 'loyalty.reward.event.read', 'Lire les événements de récompense', true)
ON CONFLICT ("code") DO NOTHING;
