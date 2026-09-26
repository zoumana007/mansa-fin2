-- A subscription invoice owns one financial-document dossier. Rendering and
-- storage remain separate so issuance never fabricates a PDF artifact.
ALTER TYPE "FinancialDocumentType" ADD VALUE IF NOT EXISTS 'SUBSCRIPTION_INVOICE';
ALTER TABLE "subscription_invoices" ADD COLUMN "financial_document_id" UUID;
CREATE UNIQUE INDEX "subscription_invoices_financial_document_id_key" ON "subscription_invoices"("financial_document_id");
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "subscription_invoices_financial_document_id_fkey" FOREIGN KEY ("financial_document_id") REFERENCES "financial_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
