-- Versioned usage definitions and immutable, source-keyed events make
-- aggregation reproducible and prevent retries from double counting usage.
CREATE TYPE "SubscriptionUsageAggregation" AS ENUM ('SUM', 'MAXIMUM', 'AVERAGE', 'LAST_VALUE', 'UNIQUE_EVENT_COUNT');

CREATE TABLE "subscription_usage_metrics" (
  "id" UUID NOT NULL,
  "plan_version_id" UUID NOT NULL,
  "internal_code" VARCHAR(100) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "aggregation" "SubscriptionUsageAggregation" NOT NULL,
  "included_units" BIGINT NOT NULL DEFAULT 0,
  "unit_price" BIGINT,
  "tier_configuration" JSONB,
  "minimum_billable_amount" BIGINT,
  "maximum_billable_amount" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_usage_metrics_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "subscription_usage_events" (
  "id" UUID NOT NULL,
  "subscription_id" UUID NOT NULL,
  "metric_id" UUID NOT NULL,
  "source_reference" VARCHAR(160) NOT NULL,
  "quantity" BIGINT NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL,
  "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "metadata" JSONB,
  CONSTRAINT "subscription_usage_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_usage_metrics_plan_version_id_internal_code_key" ON "subscription_usage_metrics"("plan_version_id", "internal_code");
CREATE INDEX "subscription_usage_metrics_plan_version_id_idx" ON "subscription_usage_metrics"("plan_version_id");
CREATE UNIQUE INDEX "subscription_usage_events_subscription_id_metric_id_source_reference_key" ON "subscription_usage_events"("subscription_id", "metric_id", "source_reference");
CREATE INDEX "subscription_usage_events_subscription_id_occurred_at_idx" ON "subscription_usage_events"("subscription_id", "occurred_at");
CREATE INDEX "subscription_usage_events_metric_id_occurred_at_idx" ON "subscription_usage_events"("metric_id", "occurred_at");

ALTER TABLE "subscription_usage_metrics" ADD CONSTRAINT "subscription_usage_metrics_plan_version_id_fkey" FOREIGN KEY ("plan_version_id") REFERENCES "subscription_plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_usage_events" ADD CONSTRAINT "subscription_usage_events_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_usage_events" ADD CONSTRAINT "subscription_usage_events_metric_id_fkey" FOREIGN KEY ("metric_id") REFERENCES "subscription_usage_metrics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
