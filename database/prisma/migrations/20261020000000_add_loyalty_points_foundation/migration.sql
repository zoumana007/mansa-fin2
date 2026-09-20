-- Loyalty is intentionally separate from wallets and the monetary Ledger.
CREATE TYPE "LoyaltyProgramStatus" AS ENUM ('DRAFT', 'REVIEW', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'ENDED', 'ARCHIVED', 'CANCELLED');
CREATE TYPE "LoyaltyProgramType" AS ENUM ('POINTS', 'CASHBACK', 'COUPONS', 'DISCOUNTS', 'TIERED_STATUS', 'PARTNER_REWARDS', 'MISSIONS', 'HYBRID');
CREATE TYPE "LoyaltyMembershipStatus" AS ENUM ('ACTIVE', 'PAUSED', 'LEFT', 'SUSPENDED', 'ENDED');
CREATE TYPE "LoyaltyPointEntryType" AS ENUM ('EARN', 'REDEEM', 'EXPIRE', 'REVERSE', 'ADJUST', 'TRANSFER_IN', 'TRANSFER_OUT', 'LOCK', 'UNLOCK');
CREATE TYPE "LoyaltyPointEntryStatus" AS ENUM ('PENDING', 'POSTED', 'REVERSED', 'BLOCKED');

CREATE TABLE "loyalty_programs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(100) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "type" "LoyaltyProgramType" NOT NULL,
  "status" "LoyaltyProgramStatus" NOT NULL DEFAULT 'DRAFT',
  "requires_consent" BOOLEAN NOT NULL DEFAULT false,
  "terms_version" VARCHAR(100) NOT NULL,
  "valid_from" TIMESTAMPTZ(6),
  "valid_until" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_programs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "loyalty_programs_validity_check" CHECK ("valid_until" IS NULL OR "valid_from" IS NULL OR "valid_until" > "valid_from")
);

CREATE TABLE "loyalty_memberships" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "program_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "status" "LoyaltyMembershipStatus" NOT NULL DEFAULT 'ACTIVE',
  "enrolled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMPTZ(6),
  "source" VARCHAR(100) NOT NULL,
  "consented_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_point_ledger_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "program_id" UUID NOT NULL,
  "membership_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "type" "LoyaltyPointEntryType" NOT NULL,
  "status" "LoyaltyPointEntryStatus" NOT NULL DEFAULT 'PENDING',
  "amount" BIGINT NOT NULL,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "source_reference" VARCHAR(160) NOT NULL,
  "expires_at" TIMESTAMPTZ(6),
  "original_entry_id" UUID,
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_point_ledger_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "loyalty_point_ledger_entries_amount_check" CHECK ("amount" <> 0)
);

CREATE TABLE "loyalty_audit" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "program_id" UUID,
  "membership_id" UUID,
  "entry_id" UUID,
  "actor_user_id" UUID,
  "action" VARCHAR(150) NOT NULL,
  "reason" VARCHAR(500),
  "details" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_audit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "loyalty_programs_country_code_code_key" ON "loyalty_programs"("country_code", "code");
CREATE INDEX "loyalty_programs_country_code_status_valid_from_valid_until_idx" ON "loyalty_programs"("country_code", "status", "valid_from", "valid_until");
CREATE UNIQUE INDEX "loyalty_memberships_program_id_user_id_key" ON "loyalty_memberships"("program_id", "user_id");
CREATE INDEX "loyalty_memberships_user_id_status_enrolled_at_idx" ON "loyalty_memberships"("user_id", "status", "enrolled_at");
CREATE UNIQUE INDEX "loyalty_point_ledger_entries_program_id_idempotency_key_key" ON "loyalty_point_ledger_entries"("program_id", "idempotency_key");
CREATE INDEX "loyalty_point_ledger_entries_membership_id_status_created_at_idx" ON "loyalty_point_ledger_entries"("membership_id", "status", "created_at");
CREATE INDEX "loyalty_point_ledger_entries_user_id_expires_at_idx" ON "loyalty_point_ledger_entries"("user_id", "expires_at");
CREATE INDEX "loyalty_point_ledger_entries_source_reference_idx" ON "loyalty_point_ledger_entries"("source_reference");
CREATE INDEX "loyalty_audit_program_id_created_at_idx" ON "loyalty_audit"("program_id", "created_at");
CREATE INDEX "loyalty_audit_membership_id_created_at_idx" ON "loyalty_audit"("membership_id", "created_at");
CREATE INDEX "loyalty_audit_entry_id_created_at_idx" ON "loyalty_audit"("entry_id", "created_at");

ALTER TABLE "loyalty_memberships" ADD CONSTRAINT "loyalty_memberships_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "loyalty_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_memberships" ADD CONSTRAINT "loyalty_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_point_ledger_entries" ADD CONSTRAINT "loyalty_point_ledger_entries_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "loyalty_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_point_ledger_entries" ADD CONSTRAINT "loyalty_point_ledger_entries_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "loyalty_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_point_ledger_entries" ADD CONSTRAINT "loyalty_point_ledger_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_point_ledger_entries" ADD CONSTRAINT "loyalty_point_ledger_entries_original_entry_id_fkey" FOREIGN KEY ("original_entry_id") REFERENCES "loyalty_point_ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_audit" ADD CONSTRAINT "loyalty_audit_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "loyalty_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_audit" ADD CONSTRAINT "loyalty_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
