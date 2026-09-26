-- Deferred changes are stored explicitly and become effective only at the
-- next billing boundary; no financial movement is introduced by this migration.
ALTER TABLE "subscriptions" ADD COLUMN "pending_plan_version_id" UUID;
ALTER TABLE "subscriptions" ADD COLUMN "pending_plan_change_at" TIMESTAMPTZ(6);
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_pending_plan_version_id_fkey" FOREIGN KEY ("pending_plan_version_id") REFERENCES "subscription_plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "subscriptions_pending_plan_change_at_idx" ON "subscriptions"("pending_plan_change_at");
