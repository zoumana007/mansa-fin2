CREATE TYPE "ClientProjectDeadlineStatus" AS ENUM ('PLANNED', 'COMPLETED', 'CANCELLED');

CREATE TABLE "client_project_deadlines" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "planned_amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
  "reminder_at" TIMESTAMPTZ(6),
  "status" "ClientProjectDeadlineStatus" NOT NULL DEFAULT 'PLANNED',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_project_deadlines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_project_deadlines_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "client_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "client_project_deadlines_project_id_status_scheduled_at_idx" ON "client_project_deadlines"("project_id", "status", "scheduled_at");
