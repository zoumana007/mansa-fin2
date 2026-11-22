CREATE TABLE "client_subscription_price_changes" (
  "id" UUID NOT NULL,
  "subscription_id" UUID NOT NULL,
  "previous_amount" BIGINT NOT NULL,
  "previous_currency" CHAR(3) NOT NULL,
  "amount" BIGINT NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "client_subscription_price_changes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "client_sub_price_changes_subscription_fkey" FOREIGN KEY ("subscription_id") REFERENCES "client_subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_sub_price_changes_positive_amounts" CHECK ("previous_amount" > 0 AND "amount" > 0)
);

CREATE INDEX "client_sub_price_changes_subscription_changed_idx"
  ON "client_subscription_price_changes" ("subscription_id", "changed_at", "id");
