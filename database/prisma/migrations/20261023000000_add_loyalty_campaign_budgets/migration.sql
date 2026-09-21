CREATE TYPE "LoyaltyCampaignStatus" AS ENUM ('DRAFT', 'REVIEW', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ENDED', 'ARCHIVED');

CREATE TABLE "loyalty_campaigns" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "program_id" UUID NOT NULL,
  "code" VARCHAR(100) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "status" "LoyaltyCampaignStatus" NOT NULL DEFAULT 'DRAFT',
  "valid_from" TIMESTAMPTZ(6),
  "valid_until" TIMESTAMPTZ(6),
  "created_by_user_id" UUID,
  "reviewed_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_campaigns_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "loyalty_campaigns_validity_check" CHECK ("valid_until" IS NULL OR "valid_from" IS NULL OR "valid_until" > "valid_from")
);

CREATE TABLE "loyalty_campaign_budgets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "campaign_id" UUID NOT NULL,
  "maximum_points" BIGINT NOT NULL,
  "consumed_points" BIGINT NOT NULL DEFAULT 0,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_campaign_budgets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "loyalty_campaign_budgets_non_negative_check" CHECK ("maximum_points" >= 0 AND "consumed_points" >= 0 AND "consumed_points" <= "maximum_points")
);

ALTER TABLE "loyalty_reward_rule_versions" ADD COLUMN "campaign_id" UUID;
CREATE UNIQUE INDEX "loyalty_campaigns_program_id_code_key" ON "loyalty_campaigns"("program_id", "code");
CREATE INDEX "loyalty_campaigns_program_id_status_valid_from_valid_until_idx" ON "loyalty_campaigns"("program_id", "status", "valid_from", "valid_until");
CREATE UNIQUE INDEX "loyalty_campaign_budgets_campaign_id_key" ON "loyalty_campaign_budgets"("campaign_id");
CREATE INDEX "loyalty_reward_rule_versions_campaign_id_idx" ON "loyalty_reward_rule_versions"("campaign_id");

ALTER TABLE "loyalty_campaigns" ADD CONSTRAINT "loyalty_campaigns_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "loyalty_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_campaign_budgets" ADD CONSTRAINT "loyalty_campaign_budgets_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "loyalty_campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_reward_rule_versions" ADD CONSTRAINT "loyalty_reward_rule_versions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "loyalty_campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "critical") VALUES
  ('72ce750c-b5e2-4a45-8000-000000000113', 'loyalty.campaign.read', 'Lire les campagnes de fidélité', true),
  ('72ce750c-b5e2-4a45-8000-000000000114', 'loyalty.campaign.create', 'Créer une campagne de fidélité', true),
  ('72ce750c-b5e2-4a45-8000-000000000115', 'loyalty.campaign.review', 'Revoir, activer ou suspendre une campagne', true),
  ('72ce750c-b5e2-4a45-8000-000000000116', 'loyalty.campaign.budget.manage', 'Gérer le budget d’une campagne', true)
ON CONFLICT ("code") DO NOTHING;
