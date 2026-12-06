CREATE TABLE "scheduled_transfer_retry_policies" (
  "id" VARCHAR(20) PRIMARY KEY CHECK ("id" = 'default'),
  "delay_minutes" INTEGER NOT NULL CHECK ("delay_minutes" BETWEEN 1 AND 1440),
  "max_retries" INTEGER NOT NULL CHECK ("max_retries" BETWEEN 0 AND 20),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "updated_at" TIMESTAMPTZ(6) NOT NULL
);

INSERT INTO "scheduled_transfer_retry_policies" ("id", "delay_minutes", "max_retries", "updated_at")
VALUES ('default', 5, 3, CURRENT_TIMESTAMP);

INSERT INTO "permissions" ("id", "code", "description", "critical")
VALUES ('a5056f15-d915-44da-a3d5-215af7ea4353', 'transfer.scheduled-retry.manage',
        'Gérer les reprises des virements planifiés', true);
