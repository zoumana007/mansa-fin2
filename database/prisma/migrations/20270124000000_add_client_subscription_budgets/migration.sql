CREATE TABLE "client_subscription_budgets" (
  "owner_user_id" UUID NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "monthly_limit" BIGINT NOT NULL,
  "warning_percent" INTEGER NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT "client_subscription_budgets_pkey" PRIMARY KEY ("owner_user_id", "currency_code"),
  CONSTRAINT "client_sub_budgets_owner_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "client_sub_budgets_limit_check" CHECK ("monthly_limit" > 0),
  CONSTRAINT "client_sub_budgets_warning_check" CHECK ("warning_percent" BETWEEN 1 AND 100),
  CONSTRAINT "client_sub_budgets_currency_check" CHECK ("currency_code" ~ '^[A-Z]{3}$')
);
