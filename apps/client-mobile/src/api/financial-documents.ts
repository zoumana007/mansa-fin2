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
  subscriptionInvoice: { publicReference: string } | null;
  versions: ClientFinancialDocumentVersion[];
}

type Fetcher = typeof fetch;

// An offer to request a private copy, never proof of official issuance.
// The download endpoint still validates ownership, MFA, permissions and snapshot.
export function canRequestPrivateWalletStatement(document: ClientFinancialDocument): boolean {
  return document.documentType === "WALLET_ACTIVITY_STATEMENT"
    && document.status === "GENERATING"
    && document.issuedAt === null
    && document.voidedAt === null
    && /^fnd_[a-f0-9]{40}$/.test(document.publicReference);
}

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
    SUBSCRIPTION_INVOICE: "Facture d’abonnement",
    ACCOUNT_OWNERSHIP_CERTIFICATE: "Attestation de compte",
    ACCOUNT_STATEMENT: "Relevé de compte",
    BALANCE_CERTIFICATE: "Attestation de solde",
    CUSTOM_EXPORT: "Export personnalisé",
    PAYMENT_RECEIPT: "Reçu de paiement",
    RIB_OR_ACCOUNT_DETAILS: "Coordonnées de compte",
    TRANSACTION_STATEMENT: "Relevé de transaction",
    TRANSFER_RECEIPT: "Reçu de virement",
    WALLET_ACTIVITY_STATEMENT: "Relevé d’activité",
  };
  return labels[type] ?? type;
}

export function financialDocumentStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    DRAFT: "Préparation",
    AVAILABLE: "Disponible",
    GENERATING: "Génération en cours",
    ISSUED: "Émis",
    REPLACED: "Remplacé",
    EXPIRED: "Expiré",
    VOIDED: "Annulé",
  };
  return labels[status] ?? status;
}
