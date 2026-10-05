ALTER TABLE "tontine_decisions" ADD COLUMN "expires_at" TIMESTAMPTZ(6);
UPDATE "tontine_decisions" SET "expires_at" = "created_at" + INTERVAL '7 days' WHERE "expires_at" IS NULL;
ALTER TABLE "tontine_decisions" ALTER COLUMN "expires_at" SET NOT NULL;
CREATE INDEX "tontine_decisions_status_expires_at_idx" ON "tontine_decisions"("status", "expires_at");
