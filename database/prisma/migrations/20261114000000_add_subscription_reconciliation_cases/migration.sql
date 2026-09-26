CREATE TYPE "SubscriptionReconciliationStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'RESOLVED', 'ESCALATED');

CREATE TABLE "subscription_reconciliation_cases" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "invoice_id" UUID,
  "source_reference" VARCHAR(160) NOT NULL,
  "mismatch_type" VARCHAR(100) NOT NULL,
  "expected_amount" BIGINT,
  "observed_amount" BIGINT,
  "currency_code" CHAR(3),
  "status" "SubscriptionReconciliationStatus" NOT NULL DEFAULT 'OPEN',
  "evidence" JSONB NOT NULL,
  "resolved_by_user_id" UUID,
  "resolved_at" TIMESTAMPTZ(6),
  "resolution_note" VARCHAR(2000),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_reconciliation_cases_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "subscription_reconciliation_cases_public_reference_key" ON "subscription_reconciliation_cases"("public_reference");
CREATE UNIQUE INDEX "subscription_reconciliation_cases_source_reference_mismatch_type_key" ON "subscription_reconciliation_cases"("source_reference", "mismatch_type");
CREATE INDEX "subscription_reconciliation_cases_status_created_at_idx" ON "subscription_reconciliation_cases"("status", "created_at");
ALTER TABLE "subscription_reconciliation_cases" ADD CONSTRAINT "subscription_reconciliation_cases_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "subscription_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
