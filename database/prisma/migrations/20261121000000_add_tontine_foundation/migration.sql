CREATE TYPE "TontineType" AS ENUM ('ROTATING_STANDARD', 'ROTATING_FLEXIBLE', 'SAVINGS_POOL', 'GOAL_BASED_GROUP', 'ORGANIZATION_TONTINE', 'FAMILY_TONTINE', 'COMMUNITY_TONTINE', 'OTHER_ALLOWED');
CREATE TYPE "TontineStatus" AS ENUM ('DRAFT', 'PENDING_CONFIGURATION', 'PENDING_VERIFICATION', 'PENDING_MEMBERS', 'READY_TO_START', 'ACTIVE', 'PAUSED', 'SUSPENDED_RISK', 'COMPLETING', 'COMPLETED', 'CANCEL_PENDING', 'CANCELLED', 'DISPUTED', 'ARCHIVED');
CREATE TYPE "TontineVisibility" AS ENUM ('PRIVATE_INVITE_ONLY', 'ORGANIZATION_ONLY', 'APPROVAL_REQUIRED', 'DISCOVERABLE_RESTRICTED', 'PUBLIC_JOIN_REQUEST');
CREATE TYPE "TontineContributionFrequency" AS ENUM ('DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'CUSTOM_SCHEDULE');
CREATE TYPE "TontineRotationMethod" AS ENUM ('FIXED_ORDER', 'RANDOMIZED_BEFORE_START', 'MEMBER_VOTE_BEFORE_START', 'ADMIN_PROPOSED_MEMBER_APPROVED', 'CUSTOM_ALLOWED_POLICY');
CREATE TYPE "TontineMemberStatus" AS ENUM ('INVITED', 'PENDING_ACCEPTANCE', 'PENDING_KYC', 'PENDING_APPROVAL', 'ACTIVE', 'LATE_RESTRICTED', 'SUSPENDED', 'EXIT_REQUESTED', 'REPLACEMENT_PENDING', 'REPLACED', 'REMOVED', 'COMPLETED', 'REJECTED');
CREATE TYPE "TontineMemberRole" AS ENUM ('CREATOR', 'ADMIN', 'CO_ADMIN', 'MEMBER');
CREATE TYPE "TontinePayoutStatus" AS ENUM ('NOT_READY', 'READY', 'PENDING_REVIEW', 'APPROVED', 'PROCESSING', 'PARTIALLY_PAID', 'PAID', 'FAILED', 'BLOCKED', 'REVERSED', 'CANCELLED');
CREATE TYPE "TontineDecisionStatus" AS ENUM ('PROPOSED', 'VOTING', 'APPROVED', 'REJECTED', 'EXPIRED', 'EXECUTED', 'CANCELLED');

CREATE TABLE "tontines" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" VARCHAR(1000),
  "type" "TontineType" NOT NULL,
  "status" "TontineStatus" NOT NULL DEFAULT 'DRAFT',
  "creator_user_id" UUID NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "contribution_amount" BIGINT NOT NULL,
  "frequency" "TontineContributionFrequency" NOT NULL,
  "custom_frequency_rule" JSONB,
  "member_target_count" INTEGER NOT NULL,
  "min_member_count" INTEGER NOT NULL,
  "max_member_count" INTEGER NOT NULL,
  "start_date" TIMESTAMPTZ(6),
  "visibility" "TontineVisibility" NOT NULL DEFAULT 'PRIVATE_INVITE_ONLY',
  "rotation_method" "TontineRotationMethod" NOT NULL DEFAULT 'FIXED_ORDER',
  "terms_version" VARCHAR(100) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontines_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontines_public_reference_key" ON "tontines"("public_reference");
CREATE INDEX "tontines_creator_user_id_created_at_idx" ON "tontines"("creator_user_id", "created_at");
CREATE INDEX "tontines_country_code_environment_status_idx" ON "tontines"("country_code", "environment", "status");
ALTER TABLE "tontines" ADD CONSTRAINT "tontines_creator_user_id_fkey" FOREIGN KEY ("creator_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tontine_rule_versions" (
  "id" UUID NOT NULL,
  "tontine_id" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "effective_at" TIMESTAMPTZ(6) NOT NULL,
  "contribution_amount" BIGINT NOT NULL,
  "frequency_rule" JSONB NOT NULL,
  "grace_period_minutes" INTEGER,
  "late_policy_ref" VARCHAR(100),
  "replacement_policy_ref" VARCHAR(100),
  "payout_policy_ref" VARCHAR(100),
  "pricing_context_hash" CHAR(64),
  "terms_hash" CHAR(64) NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tontine_rule_versions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_rule_versions_tontine_id_version_key" ON "tontine_rule_versions"("tontine_id", "version");
CREATE INDEX "tontine_rule_versions_tontine_id_effective_at_idx" ON "tontine_rule_versions"("tontine_id", "effective_at");
ALTER TABLE "tontine_rule_versions" ADD CONSTRAINT "tontine_rule_versions_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_rule_versions" ADD CONSTRAINT "tontine_rule_versions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tontine_members" (
  "id" UUID NOT NULL,
  "tontine_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "status" "TontineMemberStatus" NOT NULL DEFAULT 'INVITED',
  "role" "TontineMemberRole" NOT NULL DEFAULT 'MEMBER',
  "rotation_position" INTEGER,
  "kyc_level_snapshot" VARCHAR(80),
  "joined_at" TIMESTAMPTZ(6),
  "received_turn_at" TIMESTAMPTZ(6),
  "exit_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_members_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_members_tontine_id_user_id_key" ON "tontine_members"("tontine_id", "user_id");
CREATE UNIQUE INDEX "tontine_members_tontine_id_rotation_position_key" ON "tontine_members"("tontine_id", "rotation_position");
CREATE INDEX "tontine_members_user_id_status_idx" ON "tontine_members"("user_id", "status");
ALTER TABLE "tontine_members" ADD CONSTRAINT "tontine_members_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_members" ADD CONSTRAINT "tontine_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tontine_rounds" (
  "id" UUID NOT NULL,
  "tontine_id" UUID NOT NULL,
  "round_number" INTEGER NOT NULL,
  "beneficiary_member_id" UUID,
  "opens_at" TIMESTAMPTZ(6) NOT NULL,
  "due_at" TIMESTAMPTZ(6) NOT NULL,
  "grace_ends_at" TIMESTAMPTZ(6),
  "expected_gross_amount" BIGINT NOT NULL DEFAULT 0,
  "confirmed_gross_amount" BIGINT NOT NULL DEFAULT 0,
  "payout_status" "TontinePayoutStatus" NOT NULL DEFAULT 'NOT_READY',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_rounds_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_rounds_tontine_id_round_number_key" ON "tontine_rounds"("tontine_id", "round_number");
CREATE INDEX "tontine_rounds_tontine_id_due_at_idx" ON "tontine_rounds"("tontine_id", "due_at");
ALTER TABLE "tontine_rounds" ADD CONSTRAINT "tontine_rounds_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_rounds" ADD CONSTRAINT "tontine_rounds_beneficiary_member_id_fkey" FOREIGN KEY ("beneficiary_member_id") REFERENCES "tontine_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tontine_decisions" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "tontine_id" UUID NOT NULL,
  "type" VARCHAR(100) NOT NULL,
  "status" "TontineDecisionStatus" NOT NULL DEFAULT 'PROPOSED',
  "proposed_by_user_id" UUID NOT NULL,
  "payload" JSONB NOT NULL,
  "quorum_rule" JSONB NOT NULL,
  "approved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tontine_decisions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tontine_decisions_public_reference_key" ON "tontine_decisions"("public_reference");
CREATE INDEX "tontine_decisions_tontine_id_status_created_at_idx" ON "tontine_decisions"("tontine_id", "status", "created_at");
ALTER TABLE "tontine_decisions" ADD CONSTRAINT "tontine_decisions_tontine_id_fkey" FOREIGN KEY ("tontine_id") REFERENCES "tontines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tontine_decisions" ADD CONSTRAINT "tontine_decisions_proposed_by_user_id_fkey" FOREIGN KEY ("proposed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
