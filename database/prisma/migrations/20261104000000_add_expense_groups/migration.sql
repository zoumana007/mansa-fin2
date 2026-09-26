CREATE TYPE "ExpenseGroupMemberRole" AS ENUM ('OWNER', 'MEMBER');

CREATE TABLE "expense_groups" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(280),
  "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "expense_groups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "expense_groups_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "expense_groups_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "expense_group_members" (
  "id" UUID NOT NULL,
  "expense_group_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role" "ExpenseGroupMemberRole" NOT NULL DEFAULT 'MEMBER',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "expense_group_members_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "expense_group_members_expense_group_id_user_id_key" UNIQUE ("expense_group_id", "user_id"),
  CONSTRAINT "expense_group_members_expense_group_id_fkey" FOREIGN KEY ("expense_group_id") REFERENCES "expense_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "expense_group_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE "expense_shares" ADD COLUMN "expense_group_id" UUID;
ALTER TABLE "expense_shares" ADD CONSTRAINT "expense_shares_expense_group_id_fkey" FOREIGN KEY ("expense_group_id") REFERENCES "expense_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "expense_groups_owner_user_id_created_at_idx" ON "expense_groups"("owner_user_id", "created_at");
CREATE INDEX "expense_groups_country_code_environment_idx" ON "expense_groups"("country_code", "environment");
CREATE INDEX "expense_group_members_user_id_created_at_idx" ON "expense_group_members"("user_id", "created_at");
CREATE INDEX "expense_shares_expense_group_id_created_at_idx" ON "expense_shares"("expense_group_id", "created_at");
