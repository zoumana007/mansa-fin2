CREATE TYPE "SubscriptionCreditNoteStatus" AS ENUM ('DRAFT', 'ISSUED', 'VOIDED');
CREATE TYPE "SubscriptionCreditResolution" AS ENUM ('NONE', 'NEXT_INVOICE_CREDIT', 'REFUND_PENDING');

CREATE TABLE "subscription_credit_notes" (
  "id" UUID NOT NULL,
  "public_reference" VARCHAR(50) NOT NULL,
  "invoice_id" UUID NOT NULL,
  "status" "SubscriptionCreditNoteStatus" NOT NULL DEFAULT 'DRAFT',
  "reason" VARCHAR(500) NOT NULL,
  "corrected_lines" JSONB NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "subtotal_amount" BIGINT NOT NULL,
  "tax_amount" BIGINT NOT NULL DEFAULT 0,
  "total_amount" BIGINT NOT NULL,
  "resolution" "SubscriptionCreditResolution" NOT NULL DEFAULT 'NONE',
  "resolution_reference" VARCHAR(160),
  "created_by_user_id" UUID NOT NULL,
  "approved_by_user_id" UUID,
  "approved_at" TIMESTAMPTZ(6),
  "issued_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_credit_notes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_credit_notes_public_reference_key" ON "subscription_credit_notes"("public_reference");
CREATE INDEX "subscription_credit_notes_invoice_id_status_created_at_idx" ON "subscription_credit_notes"("invoice_id", "status", "created_at");
CREATE INDEX "subscription_credit_notes_created_by_user_id_created_at_idx" ON "subscription_credit_notes"("created_by_user_id", "created_at");

ALTER TABLE "subscription_credit_notes" ADD CONSTRAINT "subscription_credit_notes_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "subscription_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_credit_notes" ADD CONSTRAINT "subscription_credit_notes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_credit_notes" ADD CONSTRAINT "subscription_credit_notes_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
