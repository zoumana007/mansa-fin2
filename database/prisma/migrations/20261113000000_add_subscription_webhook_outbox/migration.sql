CREATE TYPE "SubscriptionWebhookEndpointStatus" AS ENUM ('ACTIVE', 'PAUSED', 'DISABLED');
CREATE TYPE "SubscriptionWebhookDeliveryStatus" AS ENUM ('PENDING', 'DELIVERED', 'FAILED', 'ABANDONED');

CREATE TABLE "subscription_webhook_endpoints" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "owner_type" VARCHAR(50) NOT NULL,
  "owner_reference" VARCHAR(100) NOT NULL,
  "endpoint_url" VARCHAR(2000) NOT NULL,
  "signing_key_reference" VARCHAR(200) NOT NULL,
  "status" "SubscriptionWebhookEndpointStatus" NOT NULL DEFAULT 'ACTIVE',
  "event_types" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_webhook_endpoints_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "subscription_webhook_events" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "event_type" VARCHAR(100) NOT NULL,
  "idempotency_key" VARCHAR(150) NOT NULL,
  "subject_reference" VARCHAR(160) NOT NULL,
  "payload" JSONB NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_webhook_events_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "subscription_webhook_deliveries" (
  "id" UUID NOT NULL,
  "endpoint_id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "attempt" INTEGER NOT NULL DEFAULT 1,
  "status" "SubscriptionWebhookDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "response_code" INTEGER,
  "attempted_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_webhook_deliveries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "subscription_webhook_endpoints_public_reference_key" ON "subscription_webhook_endpoints"("public_reference");
CREATE INDEX "subscription_webhook_endpoints_owner_type_owner_reference_status_idx" ON "subscription_webhook_endpoints"("owner_type", "owner_reference", "status");
CREATE UNIQUE INDEX "subscription_webhook_events_public_reference_key" ON "subscription_webhook_events"("public_reference");
CREATE UNIQUE INDEX "subscription_webhook_events_idempotency_key_key" ON "subscription_webhook_events"("idempotency_key");
CREATE INDEX "subscription_webhook_events_event_type_occurred_at_idx" ON "subscription_webhook_events"("event_type", "occurred_at");
CREATE UNIQUE INDEX "subscription_webhook_deliveries_endpoint_id_event_id_attempt_key" ON "subscription_webhook_deliveries"("endpoint_id", "event_id", "attempt");
CREATE INDEX "subscription_webhook_deliveries_status_attempted_at_idx" ON "subscription_webhook_deliveries"("status", "attempted_at");
ALTER TABLE "subscription_webhook_deliveries" ADD CONSTRAINT "subscription_webhook_deliveries_endpoint_id_fkey" FOREIGN KEY ("endpoint_id") REFERENCES "subscription_webhook_endpoints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_webhook_deliveries" ADD CONSTRAINT "subscription_webhook_deliveries_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "subscription_webhook_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
