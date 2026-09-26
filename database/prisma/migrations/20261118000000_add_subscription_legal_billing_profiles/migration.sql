CREATE TABLE "subscription_legal_entities" (
  "id" UUID NOT NULL,
  "owner_type" VARCHAR(50) NOT NULL,
  "owner_reference" VARCHAR(100) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "legal_name" VARCHAR(250) NOT NULL,
  "tax_identifier" VARCHAR(100),
  "address" JSONB NOT NULL,
  "legal_mentions" VARCHAR(4000),
  "active" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_legal_entities_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "subscription_billing_profiles" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "legal_name" VARCHAR(250) NOT NULL,
  "tax_identifier" VARCHAR(100),
  "address" JSONB NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_billing_profiles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "subscription_legal_entities_owner_type_owner_reference_country_code_key" ON "subscription_legal_entities"("owner_type", "owner_reference", "country_code");
CREATE INDEX "subscription_legal_entities_country_code_active_idx" ON "subscription_legal_entities"("country_code", "active");
CREATE UNIQUE INDEX "subscription_billing_profiles_user_id_country_code_key" ON "subscription_billing_profiles"("user_id", "country_code");
CREATE INDEX "subscription_billing_profiles_country_code_active_idx" ON "subscription_billing_profiles"("country_code", "active");
ALTER TABLE "subscription_billing_profiles" ADD CONSTRAINT "subscription_billing_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
