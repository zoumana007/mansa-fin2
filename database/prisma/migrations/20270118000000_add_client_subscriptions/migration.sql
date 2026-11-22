CREATE TYPE "ClientSubscriptionStatus" AS ENUM ('DETECTED', 'ACTIVE', 'PAUSED', 'UNKNOWN', 'ARCHIVED');
CREATE TYPE "ClientSubscriptionFrequency" AS ENUM ('MONTHLY', 'ANNUAL', 'CUSTOM_DAYS');

CREATE TABLE "client_subscriptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "owner_user_id" UUID NOT NULL,
  "display_name" VARCHAR(120) NOT NULL,
  "merchant_id" UUID,
  "currency_code" CHAR(3) NOT NULL,
  "amount" BIGINT NOT NULL,
  "frequency" "ClientSubscriptionFrequency" NOT NULL DEFAULT 'MONTHLY',
  "custom_frequency_days" INTEGER,
  "next_billing_at" TIMESTAMPTZ(6),
  "status" "ClientSubscriptionStatus" NOT NULL DEFAULT 'DETECTED',
  "is_essential" BOOLEAN NOT NULL DEFAULT false,
  "note" VARCHAR(1000),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "client_subscriptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_subscriptions_owner_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_subscriptions_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "client_subscriptions_currency_check" CHECK ("currency_code" = upper("currency_code")),
  CONSTRAINT "client_subscriptions_custom_frequency_check" CHECK (("frequency" <> 'CUSTOM_DAYS') OR ("custom_frequency_days" IS NOT NULL AND "custom_frequency_days" >= 1))
);
CREATE INDEX "client_subscriptions_owner_status_billing_idx" ON "client_subscriptions"("owner_user_id", "status", "next_billing_at");
