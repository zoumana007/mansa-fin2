import type { ClientSession } from "./client-session";
import type { RequestedWalletStatement } from "./wallet-statements";
import {
  canRequestPrivateWalletStatement,
  type ClientFinancialDocument,
} from "./financial-documents";
import { walletStatementApiBaseUrl, walletStatementPdfFileName } from "./wallet-statement-pdf";
import {
  DOCUMENT_REQUEST_TIMEOUT_MS,
  withDocumentRequestDeadline,
} from "./document-request-deadline";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function isPrivateWalletPdfTemplate(value: unknown): boolean {
  return (
    value === "wallet-private-pdf-v2" ||
    value === "wallet-private-calendar-pdf-v3" ||
    value === "wallet-private-portrait-pdf-v4" ||
    value === "wallet-private-refined-pdf-v5"
  );
}

/** Retrieve only the confirmation needed to archive a document from the list. */
export function readWalletStatementConfirmation(
  session: ClientSession,
  document: ClientFinancialDocument,
  fetcher: typeof fetch = fetch,
  timeoutMs = DOCUMENT_REQUEST_TIMEOUT_MS,
): Promise<RequestedWalletStatement> {
  const expected = { ...document };
  return withDocumentRequestDeadline(async (signal) => {
    if (!canRequestPrivateWalletStatement(expected) || !uuid.test(expected.id))
      throw new Error("Ce document ne peut pas être archivé comme copie privée.");
    const response = await fetcher(
      `${walletStatementApiBaseUrl(session)}/v1/financial-documents/me/wallet-statements/${expected.publicReference}`,
      {
        signal,
        redirect: "error",
        headers: { authorization: `Bearer ${session.accessToken}` },
      },
    ).catch(() => {
      throw new Error("Connexion interrompue. Réessayez sur le même relevé.");
    });
    if (!response.ok)
      throw new Error(
        "La confirmation du relevé est inaccessible. Reconnectez-vous ou actualisez vos documents.",
      );
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("La confirmation du relevé est invalide.");
    }
    if (typeof payload !== "object" || payload === null || Array.isArray(payload))
      throw new Error("La confirmation du relevé est invalide.");
    const value = payload as Record<string, unknown>;
    if (
      value.documentId !== expected.id ||
      value.publicReference !== expected.publicReference ||
      value.kind !== "WALLET_LEDGER_STATEMENT_V1" ||
      value.version !== 1 ||
      value.status !== "GENERATING" ||
      value.officiallyIssued !== false ||
      typeof value.artifactArchived !== "boolean" ||
      value.countryCode !== expected.countryCode ||
      value.currencyCode !== expected.currencyCode ||
      expected.periodStart === null ||
      expected.periodEnd === null ||
      value.periodStart !== expected.periodStart ||
      value.periodEnd !== expected.periodEnd ||
      typeof value.sourceSnapshotHash !== "string" ||
      !/^[a-f0-9]{64}$/.test(value.sourceSnapshotHash)
    )
      throw new Error("Le relevé retourné ne correspond pas au document sélectionné.");
    return {
      documentId: expected.id,
      publicReference: expected.publicReference,
      sourceSnapshotHash: value.sourceSnapshotHash,
      status: "GENERATING",
      officiallyIssued: false,
      artifactArchived: value.artifactArchived,
    };
  }, timeoutMs);
}

/** Explicit, repeatable archival of an existing private capture, never a new statement. */
export function archiveWalletStatement(
  session: ClientSession,
  confirmed: RequestedWalletStatement,
  fetcher: typeof fetch = fetch,
  timeoutMs = DOCUMENT_REQUEST_TIMEOUT_MS,
): Promise<RequestedWalletStatement> {
  // Copy before awaiting: caller changes must not retarget an authenticated operation.
  const expected = { ...confirmed };
  const lifecycle: Record<string, unknown> = expected;
  return withDocumentRequestDeadline(async (signal) => {
    walletStatementPdfFileName(expected.publicReference);
    if (
      lifecycle.status !== "GENERATING" ||
      lifecycle.officiallyIssued !== false ||
      typeof expected.artifactArchived !== "boolean" ||
      !/^[a-f0-9]{64}$/.test(expected.sourceSnapshotHash) ||
      (expected.documentId !== undefined && !uuid.test(expected.documentId))
    ) {
      throw new Error("La confirmation du relevé est invalide. Ne créez pas de nouvelle demande.");
    }
    const base = walletStatementApiBaseUrl(session);
    const response = await fetcher(
      `${base}/v1/financial-documents/me/wallet-statements/${expected.publicReference}/archive`,
      {
        method: "POST",
        signal,
        redirect: "error",
        headers: {
          authorization: `Bearer ${session.accessToken}`,
          "content-type": "application/json",
        },
        body: "{}",
      },
    ).catch(() => {
      throw new Error("Connexion interrompue. Réessayez l’archivage du même relevé.");
    });
    if (!response.ok) {
      if (response.status === 401) throw new Error("Reconnectez-vous pour archiver votre relevé.");
      if (response.status === 403)
        throw new Error(
          "L’archivage nécessite une authentification renforcée et les autorisations adaptées.",
        );
      if (response.status === 404)
        throw new Error("Ce relevé n’est plus accessible. Actualisez vos documents.");
      throw new Error("L’archivage n’a pas pu être confirmé. Réessayez sur le même relevé.");
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error("La confirmation d’archivage est invalide. Réessayez sur le même relevé.");
    }
    if (typeof payload !== "object" || payload === null || Array.isArray(payload))
      throw new Error("La confirmation d’archivage est invalide.");
    const value = payload as Record<string, unknown>;
    if (
      typeof value.documentId !== "string" ||
      !uuid.test(value.documentId) ||
      (expected.documentId !== undefined && value.documentId !== expected.documentId) ||
      value.publicReference !== expected.publicReference ||
      value.versionNumber !== 1 ||
      !isPrivateWalletPdfTemplate(value.templateVersion) ||
      value.status !== "GENERATING" ||
      value.officiallyIssued !== false ||
      value.artifactArchived !== true ||
      typeof value.contentHash !== "string" ||
      !/^[a-f0-9]{64}$/.test(value.contentHash) ||
      typeof value.byteSize !== "number" ||
      !Number.isSafeInteger(value.byteSize) ||
      value.byteSize <= 5 ||
      value.byteSize > 33554432
    ) {
      throw new Error("L’archive retournée ne correspond pas au relevé confirmé.");
    }
    // Artifact hash and snapshot hash have different meanings. Do not replace one by the other.
    return {
      documentId: value.documentId,
      publicReference: expected.publicReference,
      sourceSnapshotHash: expected.sourceSnapshotHash,
      status: "GENERATING",
      officiallyIssued: false,
      artifactArchived: true,
    };
  }, timeoutMs);
}
