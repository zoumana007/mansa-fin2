import type { ClientSession } from "./client-session";

export interface ClientFinancialDocumentVersion {
  versionNumber: number;
  templateVersion: string;
  locale: string;
  contentHash: string;
  generatedAt: string;
}

export interface ClientFinancialDocument {
  id: string;
  publicReference: string;
  documentType: string;
  status: string;
  countryCode: string;
  currencyCode: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string;
  issuedAt: string | null;
  voidedAt: string | null;
  versions: ClientFinancialDocumentVersion[];
}

type Fetcher = typeof fetch;

async function request<T>(session: ClientSession, path: string, fetcher: Fetcher): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les documents financiers sont indisponibles.";
    throw new Error(message);
  }
  return payload as T;
}

export function listClientFinancialDocuments(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientFinancialDocument[]> {
  return request(session, "/v1/financial-documents/me", fetcher);
}

export function getClientFinancialDocument(
  session: ClientSession,
  documentId: string,
  fetcher: Fetcher = fetch,
): Promise<ClientFinancialDocument> {
  return request(session, `/v1/financial-documents/me/${encodeURIComponent(documentId)}`, fetcher);
}

export function financialDocumentTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    ACCOUNT_DETAILS: "Coordonnées de compte",
    ATTESTATION: "Attestation",
    CONTRACT: "Contrat",
    RECEIPT: "Reçu",
    STATEMENT: "Relevé",
    TAX_DOCUMENT: "Document fiscal",
  };
  return labels[type] ?? type;
}

export function financialDocumentStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    DRAFT: "Préparation",
    ISSUED: "Disponible",
    VOIDED: "Annulé",
  };
  return labels[status] ?? status;
}
