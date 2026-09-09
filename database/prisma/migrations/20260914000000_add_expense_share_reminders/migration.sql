ALTER TABLE "expense_share_participants" ADD COLUMN "reminder_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "expense_share_participants" ADD COLUMN "last_reminded_at" TIMESTAMPTZ(6);
