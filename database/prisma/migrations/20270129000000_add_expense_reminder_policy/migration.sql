ALTER TABLE "client_request_expiry_policies"
  ADD COLUMN "reminder_limit" INTEGER NOT NULL DEFAULT 3 CHECK ("reminder_limit" BETWEEN 0 AND 10),
  ADD COLUMN "reminder_cooldown_hours" INTEGER NOT NULL DEFAULT 24 CHECK ("reminder_cooldown_hours" BETWEEN 1 AND 720);
