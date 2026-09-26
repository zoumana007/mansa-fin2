-- Business and Enterprise contract terms are separate from invoice and Ledger
-- history. No payment execution is introduced by this migration.
CREATE TYPE "SubscriptionAgreementStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'EXPIRED', 'TERMINATED');

CREATE TABLE "subscription_agreements" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "subscription_id" UUID NOT NULL,
  "status" "SubscriptionAgreementStatus" NOT NULL DEFAULT 'DRAFT',
  "billing_entity_type" VARCHAR(50) NOT NULL,
  "billing_entity_reference" VARCHAR(100) NOT NULL,
  "cost_center_reference" VARCHAR(100),
  "purchase_order_reference" VARCHAR(100),
  "finance_contact_email" VARCHAR(320),
  "payment_terms_days" INTEGER NOT NULL DEFAULT 0,
  "minimum_commitment_ends_at" TIMESTAMPTZ(6),
  "custom_billing_due_at" TIMESTAMPTZ(6),
  "consolidated_billing" BOOLEAN NOT NULL DEFAULT false,
  "approved_by_user_id" UUID,
  "approved_at" TIMESTAMPTZ(6),
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_agreements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_agreements_public_reference_key" ON "subscription_agreements"("public_reference");
CREATE UNIQUE INDEX "subscription_agreements_subscription_id_key" ON "subscription_agreements"("subscription_id");
CREATE INDEX "subscription_agreements_billing_entity_type_billing_entity_reference_status_idx" ON "subscription_agreements"("billing_entity_type", "billing_entity_reference", "status");
ALTER TABLE "subscription_agreements" ADD CONSTRAINT "subscription_agreements_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
