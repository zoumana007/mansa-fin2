import type { ClientSession } from "./client-session";
import { requestPrivateAccount } from "./private-account-request";

export interface ClientProfile {
  id: string;
  mansaIdentifier: string;
  username: string;
  firstName: string;
  lastName: string;
  version: number;
}

export interface ClientKycStatus {
  countryCode: string;
  level: string;
  requestedLevel: string;
  status: string;
  decisionReason: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  expiresAt: string | null;
}

export interface ClientProfileOverview {
  profile: ClientProfile | null;
  kyc: ClientKycStatus | null;
}

export interface MansaPhoneContact {
  phoneNumber: string;
  mansaIdentifier: string;
  username: string;
  firstName: string;
  lastNameMasked: string;
  verified: true;
  verificationLevel: string;
}

type Fetcher = typeof fetch;

const profileError = "Le profil Mansa est indisponible. Réessayez.";

export async function getClientProfileOverview(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientProfileOverview> {
  const [profileResult, kycResult] = await Promise.allSettled([
    requestPrivateAccount<ClientProfile | null>(
      session,
      "/v1/profiles/me",
      { method: "GET", error: profileError },
      fetcher,
    ),
    requestPrivateAccount<ClientKycStatus | null>(
      session,
      "/v1/kyc/me",
      { method: "GET", error: profileError },
      fetcher,
    ),
  ]);
  if (profileResult.status === "rejected") throw profileResult.reason;
  return {
    profile: profileResult.value,
    kyc: kycResult.status === "fulfilled" ? kycResult.value : null,
  };
}

export async function saveClientProfile(
  session: ClientSession,
  input: { username: string; firstName: string; lastName: string },
  fetcher: Fetcher = fetch,
): Promise<ClientProfile> {
  const body = {
    username: input.username.trim().toLowerCase(),
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
  };
  const saved = await requestPrivateAccount<ClientProfile | null>(
    session,
    "/v1/profiles/me",
    {
      method: "PUT",
      body,
      error:
        "Impossible de confirmer l’enregistrement du profil. Vérifiez votre profil avant de réessayer.",
    },
    fetcher,
  );
  if (
    !saved ||
    typeof saved.id !== "string" ||
    typeof saved.mansaIdentifier !== "string" ||
    !Number.isSafeInteger(saved.version) ||
    saved.version < 1 ||
    saved.username !== body.username ||
    saved.firstName !== body.firstName ||
    saved.lastName !== body.lastName
  )
    throw new Error("Le profil retourné ne confirme pas votre modification.");
  return saved;
}

export function resolveMansaPhoneContacts(
  session: ClientSession,
  contacts: string[],
  defaultCountryCode: string,
  fetcher: Fetcher = fetch,
): Promise<MansaPhoneContact[]> {
  return requestPrivateAccount<MansaPhoneContact[]>(
    session,
    "/v1/profiles/recipients/contacts",
    {
      method: "POST",
      body: { contacts, defaultCountryCode },
      error: "La recherche de contacts Mansa est indisponible.",
    },
    fetcher,
  );
}

const kycLabels: Record<string, string> = {
  NOT_STARTED: "Non démarré",
  IN_PROGRESS: "En cours",
  SUBMITTED: "Soumis",
  AUTOMATIC_REVIEW: "Vérification automatique",
  MANUAL_REVIEW: "Vérification manuelle",
  ADDITIONAL_INFORMATION_REQUIRED: "Informations complémentaires requises",
  APPROVED: "Approuvé",
  REJECTED: "Refusé",
  EXPIRED: "Expiré",
};

export function kycStatusLabel(status: string): string {
  return kycLabels[status] ?? status;
}
