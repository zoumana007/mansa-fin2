ALTER TABLE "client_subscriptions"
  ADD COLUMN "reminder_lead_days" INTEGER,
  ADD CONSTRAINT "client_subscriptions_reminder_lead_days_check"
    CHECK ("reminder_lead_days" IN (0, 1, 3, 7, 14, 30));
