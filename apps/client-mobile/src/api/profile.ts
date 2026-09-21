import type { ClientSession } from "./client-session";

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

async function get<T>(session: ClientSession, path: string, fetcher: Fetcher): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le profil Mansa est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

async function put<T>(
  session: ClientSession,
  path: string,
  body: Record<string, string>,
  fetcher: Fetcher,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Le profil Mansa ne peut pas être enregistré.";
    throw new Error(message);
  }
  return payload as T;
}

async function post<T>(
  session: ClientSession,
  path: string,
  body: Record<string, unknown>,
  fetcher: Fetcher,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La recherche de contacts Mansa est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export async function getClientProfileOverview(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientProfileOverview> {
  const [profileResult, kycResult] = await Promise.allSettled([
    get<ClientProfile | null>(session, "/v1/profiles/me", fetcher),
    get<ClientKycStatus | null>(session, "/v1/kyc/me", fetcher),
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
  return put<ClientProfile>(
    session,
    "/v1/profiles/me",
    {
      username: input.username.trim().toLowerCase(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
    },
    fetcher,
  );
}

export function resolveMansaPhoneContacts(
  session: ClientSession,
  contacts: string[],
  defaultCountryCode: string,
  fetcher: Fetcher = fetch,
): Promise<MansaPhoneContact[]> {
  return post<MansaPhoneContact[]>(
    session,
    "/v1/profiles/recipients/contacts",
    { contacts, defaultCountryCode },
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
