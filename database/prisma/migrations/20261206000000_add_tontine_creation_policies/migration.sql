ALTER TABLE "tontines"
  ADD COLUMN "share_policy" JSONB,
  ADD COLUMN "death_policy" JSONB,
  ADD COLUMN "governance_policy" JSONB;

ALTER TABLE "tontine_rule_versions"
  ADD COLUMN "policy_snapshot" JSONB;
