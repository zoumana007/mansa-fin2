CREATE TABLE "client_project_checklist_items" (
  "id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(240) NOT NULL,
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "client_project_checklist_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_project_checklist_items_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "client_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "client_project_checklist_items_project_id_created_at_idx" ON "client_project_checklist_items"("project_id", "created_at");
