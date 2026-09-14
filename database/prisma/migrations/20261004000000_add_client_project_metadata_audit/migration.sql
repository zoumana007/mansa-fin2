ALTER TABLE "client_projects"
  ADD COLUMN "priority" INTEGER,
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "status_changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD CONSTRAINT "client_projects_priority_range" CHECK ("priority" IS NULL OR "priority" BETWEEN 1 AND 5);

CREATE TABLE "client_project_audit" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "action" VARCHAR(80) NOT NULL,
  "from_status" "ClientProjectStatus",
  "to_status" "ClientProjectStatus",
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "client_project_audit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_project_audit_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "client_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_project_audit_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "client_project_audit_project_id_created_at_idx" ON "client_project_audit"("project_id", "created_at");
CREATE INDEX "client_project_audit_actor_user_id_created_at_idx" ON "client_project_audit"("actor_user_id", "created_at");
