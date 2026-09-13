CREATE TYPE "ClientProjectStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED', 'ARCHIVED');
CREATE TABLE "client_projects" (
  "id" UUID NOT NULL, "owner_user_id" UUID NOT NULL, "title" VARCHAR(150) NOT NULL, "category" VARCHAR(80) NOT NULL,
  "target_amount" BIGINT NOT NULL, "current_amount" BIGINT NOT NULL DEFAULT 0, "currency_code" CHAR(3) NOT NULL,
  "country_code" CHAR(2) NOT NULL, "target_date" TIMESTAMPTZ(6), "status" "ClientProjectStatus" NOT NULL DEFAULT 'DRAFT',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_projects_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_projects_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_projects_target_amount_positive" CHECK ("target_amount" > 0),
  CONSTRAINT "client_projects_current_amount_nonnegative" CHECK ("current_amount" >= 0)
);
CREATE INDEX "client_projects_owner_user_id_status_created_at_idx" ON "client_projects"("owner_user_id", "status", "created_at");
