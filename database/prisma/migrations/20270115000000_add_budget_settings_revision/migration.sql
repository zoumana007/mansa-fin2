ALTER TABLE "client_budgets"
  ADD COLUMN "settings_revision" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "client_budgets_settings_revision_check" CHECK ("settings_revision" >= 0);
