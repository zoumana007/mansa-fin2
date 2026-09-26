ALTER TABLE "subscription_invoices" ADD COLUMN "legal_number" VARCHAR(100);
CREATE UNIQUE INDEX "subscription_invoices_legal_number_key" ON "subscription_invoices"("legal_number");
CREATE TABLE "subscription_invoice_number_sequences" (
  "id" UUID NOT NULL,
  "issuer_type" VARCHAR(50) NOT NULL,
  "issuer_reference" VARCHAR(100) NOT NULL,
  "country_code" CHAR(2) NOT NULL,
  "calendar_year" INTEGER NOT NULL,
  "next_value" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "subscription_invoice_number_sequences_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "subscription_invoice_number_sequences_issuer_type_issuer_reference_country_code_calendar_year_key" ON "subscription_invoice_number_sequences"("issuer_type", "issuer_reference", "country_code", "calendar_year");
