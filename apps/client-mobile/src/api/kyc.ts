import type { ClientSession } from "./client-session";
import type { ClientKycStatus } from "./profile";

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

export const KYC_CLIENT_ACTIONS = ["START", "RESTART", "REFRESH", "CONTACT_SUPPORT"] as const;
export type KycClientAction = (typeof KYC_CLIENT_ACTIONS)[number];

export interface ClientKycRuntime {
  schemaVersion: 1;
  state: KycClientState;
  providerConfigured: boolean;
  providerCaptureAvailable: boolean;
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
