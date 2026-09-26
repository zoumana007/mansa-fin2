-- P1-SUB-01: durable subscription records only.  This migration deliberately
-- contains no payment, wallet or Ledger write; a future billing run may link
-- an issued invoice to a posted ledger transaction.
CREATE TYPE "SubscriptionPlanStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');
CREATE TYPE "SubscriptionPlanType" AS ENUM ('FREE', 'FIXED_RECURRING', 'PER_SEAT', 'USAGE_BASED', 'TIERED_USAGE', 'FIXED_PLUS_USAGE', 'PREPAID_RECURRING', 'CONTRACTUAL', 'CUSTOM_ENTERPRISE');
CREATE TYPE "SubscriptionBillingInterval" AS ENUM ('DAY', 'WEEK', 'MONTH', 'QUARTER', 'SEMESTER', 'YEAR', 'CUSTOM_DAYS', 'CUSTOM_CALENDAR');
CREATE TYPE "SubscriptionStatus" AS ENUM ('DRAFT', 'TRIALING', 'ACTIVE', 'PAST_DUE', 'GRACE_PERIOD', 'PAUSED', 'SUSPENDED', 'CANCEL_AT_PERIOD_END', 'CANCELLED', 'EXPIRED', 'TERMINATED', 'UNDER_REVIEW');
CREATE TYPE "SubscriptionInvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'VOID', 'OVERDUE', 'UNCOLLECTIBLE', 'CREDITED');
CREATE TYPE "SubscriptionPaymentMethodType" AS ENUM ('WALLET', 'MOBILE_MONEY', 'CARD_TOKEN', 'BANK_DEBIT', 'SCHEDULED_TRANSFER', 'ORGANIZATION_ACCOUNT', 'PREPAID_CREDIT', 'PARTNER_MANDATE');

CREATE TABLE "subscription_plans" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "owner_type" VARCHAR(40) NOT NULL,
  "owner_reference" VARCHAR(100) NOT NULL,
  "internal_code" VARCHAR(100) NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "description" VARCHAR(2000),
  "type" "SubscriptionPlanType" NOT NULL,
  "status" "SubscriptionPlanStatus" NOT NULL DEFAULT 'DRAFT',
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_plans_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "subscription_plans_owner_type_owner_reference_internal_code_key" UNIQUE ("owner_type", "owner_reference", "internal_code")
);

CREATE TABLE "subscription_plan_versions" (
  "id" UUID NOT NULL,
  "plan_id" UUID NOT NULL,
  "version_number" INTEGER NOT NULL,
  "effective_at" TIMESTAMPTZ(6) NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "base_amount" BIGINT NOT NULL,
  "billing_interval" "SubscriptionBillingInterval" NOT NULL,
  "interval_count" INTEGER NOT NULL DEFAULT 1,
  "trial_days" INTEGER NOT NULL DEFAULT 0,
  "cancellation_policy" JSONB,
  "proration_policy" JSONB,
  "tax_configuration" JSONB,
  "entitlements" JSONB,
  "limits" JSONB,
  "terms_version" VARCHAR(100) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_plan_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_plan_versions_plan_id_version_number_key" UNIQUE ("plan_id", "version_number"),
  CONSTRAINT "subscription_plan_versions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "subscriptions" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "subscriber_user_id" UUID NOT NULL,
  "plan_version_id" UUID NOT NULL,
  "consent_record_id" UUID,
  "currency_code" CHAR(3) NOT NULL,
  "payment_method_type" "SubscriptionPaymentMethodType",
  "payment_method_reference" VARCHAR(150),
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'DRAFT',
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "started_at" TIMESTAMPTZ(6) NOT NULL,
  "current_period_start" TIMESTAMPTZ(6) NOT NULL,
  "current_period_end" TIMESTAMPTZ(6) NOT NULL,
  "next_billing_at" TIMESTAMPTZ(6),
  "cancel_at" TIMESTAMPTZ(6),
  "country_code" CHAR(2) NOT NULL,
  "environment" VARCHAR(30) NOT NULL,
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscriptions_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "subscriptions_consent_record_id_key" UNIQUE ("consent_record_id"),
  CONSTRAINT "subscriptions_subscriber_user_id_fkey" FOREIGN KEY ("subscriber_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "subscriptions_plan_version_id_fkey" FOREIGN KEY ("plan_version_id") REFERENCES "subscription_plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "subscriptions_consent_record_id_fkey" FOREIGN KEY ("consent_record_id") REFERENCES "consent_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "subscription_invoices" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "subscription_id" UUID NOT NULL,
  "ledger_transaction_id" UUID,
  "status" "SubscriptionInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
  "currency_code" CHAR(3) NOT NULL,
  "subtotal_amount" BIGINT NOT NULL,
  "tax_amount" BIGINT NOT NULL DEFAULT 0,
  "total_amount" BIGINT NOT NULL,
  "issued_at" TIMESTAMPTZ(6),
  "due_at" TIMESTAMPTZ(6),
  "period_start" TIMESTAMPTZ(6) NOT NULL,
  "period_end" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_invoices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_invoices_public_reference_key" UNIQUE ("public_reference"),
  CONSTRAINT "subscription_invoices_ledger_transaction_id_key" UNIQUE ("ledger_transaction_id"),
  CONSTRAINT "subscription_invoices_subscription_id_period_start_period_end_key" UNIQUE ("subscription_id", "period_start", "period_end"),
  CONSTRAINT "subscription_invoices_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "subscription_invoices_ledger_transaction_id_fkey" FOREIGN KEY ("ledger_transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "subscription_plans_status_created_at_idx" ON "subscription_plans"("status", "created_at");
CREATE INDEX "subscription_plan_versions_plan_id_effective_at_idx" ON "subscription_plan_versions"("plan_id", "effective_at");
CREATE INDEX "subscriptions_subscriber_user_id_status_created_at_idx" ON "subscriptions"("subscriber_user_id", "status", "created_at");
CREATE INDEX "subscriptions_status_next_billing_at_idx" ON "subscriptions"("status", "next_billing_at");
CREATE INDEX "subscription_invoices_subscription_id_status_created_at_idx" ON "subscription_invoices"("subscription_id", "status", "created_at");
CREATE INDEX "subscription_invoices_status_due_at_idx" ON "subscription_invoices"("status", "due_at");
