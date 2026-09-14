CREATE TYPE "ClientProjectReminderStatus" AS ENUM ('PENDING', 'DISMISSED');

CREATE TABLE "client_project_reminders" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
  "status" "ClientProjectReminderStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_project_reminders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_project_reminders_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "client_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "client_project_reminders_project_id_status_scheduled_at_idx" ON "client_project_reminders"("project_id", "status", "scheduled_at");
