import type { ClientFinancialDocument } from "../../src/api/financial-documents";

export function financialDocumentFixture(
  overrides: Partial<ClientFinancialDocument> = {},
): ClientFinancialDocument {
  return {
    id: "document/id",
    publicReference: "doc_owned",
    documentType: "WALLET_ACTIVITY_STATEMENT",
    status: "GENERATING",
    countryCode: "ML",
    currencyCode: "XOF",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2026-02-01T00:00:00.000Z",
    createdAt: "2026-02-01T12:00:00.000Z",
    issuedAt: null,
    voidedAt: null,
    subscriptionInvoice: null,
    versions: [],
    ...overrides,
  };
}
