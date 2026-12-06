ALTER TABLE "support_tickets" ADD COLUMN "scheduled_run_id" UUID;

CREATE UNIQUE INDEX "support_tickets_scheduled_run_id_key"
ON "support_tickets" ("scheduled_run_id");

ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_scheduled_run_id_fkey"
FOREIGN KEY ("scheduled_run_id") REFERENCES "scheduled_transfer_runs" ("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
