import type { ClientSession } from "./client-session";
import { parseClientFinancialDocument, parseClientFinancialDocuments } from "./financial-document-contract";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
import { DOCUMENT_REQUEST_TIMEOUT_MS, withDocumentRequestDeadline } from "./document-request-deadline";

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

function request(session: ClientSession, path: string, fetcher: Fetcher, timeoutMs: number): Promise<unknown> {
  return withDocumentRequestDeadline((signal) => requestWithSignal(session, path, fetcher, signal), timeoutMs);
}

async function requestWithSignal(session: ClientSession, path: string, fetcher: Fetcher, signal: AbortSignal): Promise<unknown> {
  const response = await fetcher(`${walletStatementApiBaseUrl(session)}${path}`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
    redirect: "error",
    signal,
  }).catch(() => {
    throw new Error("Connexion interrompue. Réessayez de charger vos documents.");
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error("Reconnectez-vous pour consulter vos documents.");
    if (response.status === 403) throw new Error("Vous n’avez pas l’autorisation de consulter ces documents.");
    if (response.status === 404) throw new Error("Ce document est introuvable ou n’est plus accessible.");
    throw new Error("Les documents financiers sont indisponibles. Réessayez plus tard.");
  }
  try {
    return await response.json() as unknown;
  } catch {
    throw new Error("La réponse documentaire est invalide. Réessayez plus tard.");
  }
}

export async function listClientFinancialDocuments(
  session: ClientSession,
  fetcher: Fetcher = fetch,
  timeoutMs = DOCUMENT_REQUEST_TIMEOUT_MS,
): Promise<ClientFinancialDocument[]> {
  return parseClientFinancialDocuments(await request(session, "/v1/financial-documents/me", fetcher, timeoutMs));
}

export async function getClientFinancialDocument(
  session: ClientSession,
  documentId: string,
  fetcher: Fetcher = fetch,
  timeoutMs = DOCUMENT_REQUEST_TIMEOUT_MS,
): Promise<ClientFinancialDocument> {
  const document = parseClientFinancialDocument(await request(session, `/v1/financial-documents/me/${encodeURIComponent(documentId)}`, fetcher, timeoutMs));
  if (document.id !== documentId) throw new Error("Le document retourné ne correspond pas à votre sélection.");
  return document;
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
  return Object.hasOwn(labels, type) ? labels[type] ?? type : type;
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
  return Object.hasOwn(labels, status) ? labels[status] ?? status : status;
}
