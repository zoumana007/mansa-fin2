-- A plan is not purchasable in a country until Control explicitly enables it.
CREATE TABLE "subscription_plan_countries" (
  "id" UUID NOT NULL,
  "plan_id" UUID NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_plan_countries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_plan_countries_plan_id_country_code_key" UNIQUE ("plan_id", "country_code"),
  CONSTRAINT "subscription_plan_countries_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "subscription_plan_countries_country_code_enabled_idx" ON "subscription_plan_countries"("country_code", "enabled");
