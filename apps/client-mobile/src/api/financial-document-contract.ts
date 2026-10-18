import type {
  ClientFinancialDocument,
  ClientFinancialDocumentVersion,
} from "./financial-documents";

const invalid = () => new Error("La réponse documentaire est invalide. Réessayez plus tard.");
function hasControl(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}
function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown, max = 256): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    hasControl(value)
  )
    throw invalid();
  return value;
}
function date(value: unknown): string {
  const result = text(value, 24);
  const parsed = new Date(result);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== result) throw invalid();
  return result;
}
function nullableDate(value: unknown): string | null {
  return value === null ? null : date(value);
}
function version(value: unknown): ClientFinancialDocumentVersion {
  const raw = object(value);
  if (
    typeof raw.versionNumber !== "number" ||
    !Number.isSafeInteger(raw.versionNumber) ||
    raw.versionNumber < 1
  )
    throw invalid();
  return {
    versionNumber: raw.versionNumber,
    templateVersion: text(raw.templateVersion),
    locale: text(raw.locale, 35),
    contentHash: text(raw.contentHash),
    generatedAt: date(raw.generatedAt),
  };
}

/** Validate and project metadata only; no raw response fields reach document screens. */
export function parseClientFinancialDocument(value: unknown): ClientFinancialDocument {
  const raw = object(value);
  const documentType = text(raw.documentType, 100);
  const status = text(raw.status, 100);
  const countryCode = text(raw.countryCode, 2);
  const currencyCode = raw.currencyCode === null ? null : text(raw.currencyCode, 3);
  if (
    !/^[A-Z][A-Z0-9_]*$/.test(documentType) ||
    !/^[A-Z][A-Z0-9_]*$/.test(status) ||
    !/^[A-Z]{2}$/.test(countryCode) ||
    (currencyCode !== null && !/^[A-Z]{3}$/.test(currencyCode)) ||
    !Array.isArray(raw.versions) ||
    raw.versions.length > 100
  )
    throw invalid();
  const versions = raw.versions.map(version);
  if (new Set(versions.map((item) => item.versionNumber)).size !== versions.length) throw invalid();
  const invoice = raw.subscriptionInvoice === null ? null : object(raw.subscriptionInvoice);
  const periodStart = nullableDate(raw.periodStart);
  const periodEnd = nullableDate(raw.periodEnd);
  if (
    periodStart !== null &&
    periodEnd !== null &&
    (periodEnd < periodStart ||
      (documentType === "WALLET_ACTIVITY_STATEMENT" && periodEnd === periodStart))
  )
    throw invalid();
  return {
    id: text(raw.id),
    publicReference: text(raw.publicReference),
    documentType,
    status,
    countryCode,
    currencyCode,
    periodStart,
    periodEnd,
    createdAt: date(raw.createdAt),
    issuedAt: nullableDate(raw.issuedAt),
    voidedAt: nullableDate(raw.voidedAt),
    subscriptionInvoice:
      invoice === null ? null : { publicReference: text(invoice.publicReference) },
    versions,
  };
}

export function parseClientFinancialDocuments(value: unknown): ClientFinancialDocument[] {
  if (!Array.isArray(value) || value.length > 100) throw invalid();
  const documents = value.map(parseClientFinancialDocument);
  if (
    new Set(documents.map((item) => item.id)).size !== documents.length ||
    new Set(documents.map((item) => item.publicReference)).size !== documents.length
  )
    throw invalid();
  return documents;
}
