-- Recoverable recurring-payment attempts are recorded before any Ledger
-- posting. This migration does not create a payment connector or debit funds.
CREATE TYPE "SubscriptionPaymentAttemptStatus" AS ENUM ('CREATED', 'DISPATCHED', 'SUCCEEDED', 'FAILED', 'ABANDONED');
CREATE TYPE "SubscriptionPaymentFailureCategory" AS ENUM ('INSUFFICIENT_FUNDS', 'EXPIRED_OR_INVALID_MANDATE', 'PROVIDER_UNAVAILABLE', 'TIMEOUT', 'DECLINED', 'SUSPECTED_FRAUD', 'UNKNOWN');

ALTER TABLE "subscription_plan_versions" ADD COLUMN "collection_policy" JSONB;
ALTER TABLE "subscriptions" ADD COLUMN "next_collection_attempt_at" TIMESTAMPTZ(6);
ALTER TABLE "subscriptions" ADD COLUMN "payment_failure_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "subscriptions" ADD COLUMN "last_payment_failure_at" TIMESTAMPTZ(6);
ALTER TABLE "subscriptions" ADD COLUMN "grace_period_ends_at" TIMESTAMPTZ(6);

CREATE TABLE "subscription_payment_attempts" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "subscription_id" UUID NOT NULL,
  "invoice_id" UUID NOT NULL,
  "idempotency_key" VARCHAR(150) NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "status" "SubscriptionPaymentAttemptStatus" NOT NULL DEFAULT 'CREATED',
  "failure_category" "SubscriptionPaymentFailureCategory",
  "provider_reference" VARCHAR(150),
  "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_payment_attempts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_payment_attempts_public_reference_key" ON "subscription_payment_attempts"("public_reference");
CREATE UNIQUE INDEX "subscription_payment_attempts_idempotency_key_key" ON "subscription_payment_attempts"("idempotency_key");
CREATE UNIQUE INDEX "subscription_payment_attempts_invoice_id_attempt_number_key" ON "subscription_payment_attempts"("invoice_id", "attempt_number");
CREATE INDEX "subscription_payment_attempts_subscription_id_status_scheduled_at_idx" ON "subscription_payment_attempts"("subscription_id", "status", "scheduled_at");
CREATE INDEX "subscription_payment_attempts_invoice_id_status_idx" ON "subscription_payment_attempts"("invoice_id", "status");
CREATE INDEX "subscriptions_status_next_collection_attempt_at_idx" ON "subscriptions"("status", "next_collection_attempt_at");

ALTER TABLE "subscription_payment_attempts" ADD CONSTRAINT "subscription_payment_attempts_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_payment_attempts" ADD CONSTRAINT "subscription_payment_attempts_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "subscription_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
