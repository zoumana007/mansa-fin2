import type { ClientSession } from "./client-session";
import type { ClientKycStatus } from "./profile";
import { withDocumentRequestDeadline } from "./document-request-deadline";

type Fetcher = typeof fetch;

export const KYC_CLIENT_STATES = [
  "START",
  "WAITING_PROVIDER",
  "UNDER_REVIEW",
  "ACTION_REQUIRED",
  "APPROVED",
  "SUSPENDED",
  "UNAVAILABLE",
] as const;
export type KycClientState = (typeof KYC_CLIENT_STATES)[number];

export const KYC_CLIENT_ACTIONS = [
  "START",
  "RESTART",
  "REFRESH",
  "CONTACT_SUPPORT",
  "UPLOAD_DOCUMENTS",
] as const;
export type KycClientAction = (typeof KYC_CLIENT_ACTIONS)[number];

export interface ClientKycRuntime {
  schemaVersion: 1;
  state: KycClientState;
  providerConfigured: boolean;
  providerCaptureAvailable: boolean;
  manualUploadAvailable?: boolean;
  profile: ClientKycStatus | null;
  allowedActions: KycClientAction[];
  message: string;
}

const clientStates = new Set<string>(KYC_CLIENT_STATES);
const clientActions = new Set<string>(KYC_CLIENT_ACTIONS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseStatus(value: unknown): ClientKycStatus | null {
  if (value === null) return null;
  if (!isRecord(value)) throw new Error("Statut KYC invalide.");
  if (
    typeof value.countryCode !== "string" ||
    typeof value.level !== "string" ||
    typeof value.requestedLevel !== "string" ||
    typeof value.status !== "string" ||
    (value.decisionReason !== null && typeof value.decisionReason !== "string") ||
    (value.submittedAt !== null && typeof value.submittedAt !== "string") ||
    (value.reviewedAt !== null && typeof value.reviewedAt !== "string") ||
    (value.expiresAt !== null && typeof value.expiresAt !== "string")
  ) {
    throw new Error("Statut KYC invalide.");
  }
  return value as unknown as ClientKycStatus;
}

export function parseKycRuntime(payload: unknown): ClientKycRuntime {
  if (!isRecord(payload) || payload.schemaVersion !== 1)
    throw new Error("Version KYC non supportée.");
  if (typeof payload.state !== "string" || !clientStates.has(payload.state))
    throw new Error("État KYC non supporté.");
  if (
    typeof payload.providerConfigured !== "boolean" ||
    typeof payload.providerCaptureAvailable !== "boolean"
  ) {
    throw new Error("Configuration fournisseur KYC invalide.");
  }
  if (!payload.providerConfigured && payload.providerCaptureAvailable) {
    throw new Error("Capture KYC incohérente sans fournisseur configuré.");
  }
  if (
    payload.manualUploadAvailable !== undefined &&
    typeof payload.manualUploadAvailable !== "boolean"
  )
    throw new Error("Configuration du dépôt KYC invalide.");
  if (typeof payload.message !== "string" || !Array.isArray(payload.allowedActions)) {
    throw new Error("Contrat KYC invalide.");
  }
  if (
    !payload.allowedActions.every(
      (action) => typeof action === "string" && clientActions.has(action),
    )
  ) {
    throw new Error("Action KYC non supportée.");
  }
  const profile = parseStatus(payload.profile);
  if (
    payload.allowedActions.includes("UPLOAD_DOCUMENTS") &&
    (payload.manualUploadAvailable !== true ||
      profile === null ||
      !["IN_PROGRESS", "ADDITIONAL_INFORMATION_REQUIRED"].includes(profile.status))
  )
    throw new Error("Action de dépôt KYC incohérente.");
  if (payload.state === "START" && profile !== null && profile.status !== "NOT_STARTED") {
    throw new Error("État KYC de démarrage incohérent.");
  }
  return { ...payload, profile } as unknown as ClientKycRuntime;
}

async function parseResponse(
  response: Response,
  fallbackMessage: string,
): Promise<ClientKycStatus> {
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : fallbackMessage;
    throw new Error(message);
  }
  return payload as ClientKycStatus;
}

export async function getKycRuntime(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientKycRuntime> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/kyc/me/runtime`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("Le parcours KYC est momentanément indisponible.");
  return parseKycRuntime(payload);
}

export async function startInitialKyc(
  session: ClientSession,
  countryCode: string,
  fetcher: Fetcher = fetch,
): Promise<ClientKycStatus> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/kyc/me/start`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ countryCode: countryCode.toUpperCase(), requestedLevel: "LEVEL_1" }),
  });
  return parseResponse(response, "La vérification d’identité ne peut pas être démarrée.");
}

export const manualKycKinds = ["PASSPORT", "IDENTITY_FRONT", "IDENTITY_BACK"] as const;
export type ManualKycKind = (typeof manualKycKinds)[number];
export const manualKycContentTypes = ["application/pdf", "image/jpeg", "image/png"] as const;
export const manualKycMaxBytes = 10 * 1024 * 1024;
export interface ManualKycDocument {
  id: string;
  kind: string;
  status: string;
}
export interface ManualKycUpload {
  kind: ManualKycKind;
  contentHash: string;
  contentType: string;
  byteSize: number;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function kycDocumentsRequest(
  session: ClientSession,
  path: string,
  fetcher: Fetcher,
  body?: unknown,
  post = body !== undefined,
) {
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(
      `${session.apiBaseUrl.replace(/\/$/, "")}/v1/kyc/me/documents${path}`,
      {
        signal,
        cache: "no-store",
        redirect: "error",
        method: post ? "POST" : "GET",
        headers: {
          authorization: `Bearer ${session.accessToken}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
    );
    if (!response.ok)
      throw new Error(
        response.status === 401
          ? "Reconnectez-vous pour consulter votre dossier."
          : "La demande KYC n’a pas pu être confirmée.",
      );
    return response.json() as Promise<unknown>;
  });
}

export async function listManualKycDocuments(session: ClientSession, fetcher: Fetcher = fetch) {
  const records = await kycDocumentsRequest(session, "", fetcher);
  if (!Array.isArray(records) || records.length > 100) throw new Error("Liste de pièces invalide.");
  return records.map((item: unknown): ManualKycDocument => {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      !uuid.test(item.id) ||
      typeof item.kind !== "string" ||
      typeof item.status !== "string"
    )
      throw new Error("Pièce KYC invalide.");
    return { id: item.id, kind: item.kind, status: item.status };
  });
}

export async function prepareManualKycDocument(
  session: ClientSession,
  input: ManualKycUpload,
  fetcher: Fetcher = fetch,
) {
  const prepared = await kycDocumentsRequest(session, "/prepare", fetcher, input);
  if (
    !isRecord(prepared) ||
    typeof prepared.documentId !== "string" ||
    !uuid.test(prepared.documentId)
  )
    throw new Error("Dépôt KYC invalide.");
  if (prepared.status === "CAPTURED")
    return { documentId: prepared.documentId, status: "CAPTURED" as const };
  if (
    prepared.status !== "PENDING_UPLOAD" ||
    typeof prepared.uploadUrl !== "string" ||
    typeof prepared.expiresAt !== "string" ||
    !(Date.parse(prepared.expiresAt) > Date.now()) ||
    !isRecord(prepared.headers)
  )
    throw new Error("Dépôt KYC indisponible ou expiré.");
  const url = new URL(prepared.uploadUrl);
  if (
    url.username ||
    url.password ||
    url.hash ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
  )
    throw new Error("Destination du dépôt KYC invalide.");
  const checksum = prepared.headers["x-amz-checksum-sha256"];
  if (
    Object.keys(prepared.headers).length !== 4 ||
    prepared.headers["Content-Type"] !== input.contentType ||
    prepared.headers["x-amz-server-side-encryption"] !== "AES256" ||
    prepared.headers["If-None-Match"] !== "*" ||
    typeof checksum !== "string" ||
    !/^[A-Za-z0-9+/]{43}=$/.test(checksum)
  )
    throw new Error("Dépôt KYC invalide.");
  return {
    documentId: prepared.documentId,
    status: "PENDING_UPLOAD" as const,
    uploadUrl: prepared.uploadUrl,
    headers: {
      "Content-Type": input.contentType,
      "x-amz-server-side-encryption": "AES256",
      "If-None-Match": "*",
      "x-amz-checksum-sha256": checksum,
    },
  };
}

export async function confirmManualKycDocument(
  session: ClientSession,
  id: string,
  input: Omit<ManualKycUpload, "kind">,
  fetcher: Fetcher = fetch,
) {
  if (!uuid.test(id)) throw new Error("Pièce KYC invalide.");
  const result = await kycDocumentsRequest(session, `/${id}/confirm-upload`, fetcher, input);
  if (!isRecord(result) || result.id !== id || result.status !== "CAPTURED")
    throw new Error("Dépôt KYC non confirmé.");
}

export async function submitManualKycDocuments(session: ClientSession, fetcher: Fetcher = fetch) {
  const result = parseStatus(
    await kycDocumentsRequest(session, "/submit", fetcher, undefined, true),
  );
  if (result?.status !== "MANUAL_REVIEW") throw new Error("Soumission KYC non confirmée.");
  return result;
}

export async function removeManualKycDocument(
  session: ClientSession,
  id: string,
  fetcher: Fetcher = fetch,
) {
  if (!uuid.test(id)) throw new Error("Pièce KYC invalide.");
  const response = await kycDocumentsRequest(session, `/${id}/remove`, fetcher, undefined, true);
  if (!isRecord(response) || response.id !== id || response.status !== "REMOVED")
    throw new Error("Retrait de la pièce non confirmé.");
}
