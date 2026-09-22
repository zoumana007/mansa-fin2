import type { ClientSession } from "./client-session";

export interface ClientVerificationChallenge {
  challengeId?: string;
  channel: string;
  expiresAt: string;
  maskedContact: string;
  nextAction?: "CONTACT_SUPPORT" | "DONE" | "ENTER_CODE" | "RESTART" | "WAIT";
  remainingAttempts?: number;
  resendAvailableAt?: string;
  status: string;
}

type Fetcher = typeof fetch;

async function request<T>(
  session: ClientSession,
  path: string,
  method: "GET" | "POST",
  body?: unknown,
  fetcher: Fetcher = fetch,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La vérification Mansa est indisponible.";
    throw new Error(message);
  }
  return payload as T;
}

export function createVerificationRequestId(now = Date.now(), random = Math.random()): string {
  return `verification-${now.toString(36)}-${random.toString(36).slice(2, 14)}`;
}

export function createClientVerificationChallenge(
  session: ClientSession,
  input: {
    contactType: "PHONE" | "EMAIL";
    contact: string;
    purpose: "SIGNUP_PHONE_VERIFY" | "SIGNUP_EMAIL_VERIFY";
    channel: "SMS" | "WHATSAPP" | "EMAIL_OTP" | "EMAIL_MAGIC_LINK";
    clientRequestId: string;
    countryCode?: string;
  },
  fetcher?: Fetcher,
): Promise<ClientVerificationChallenge> {
  return request(session, "/v1/verification-challenges", "POST", input, fetcher);
}

export function verifyClientVerificationChallenge(
  session: ClientSession,
  challengeId: string,
  code: string,
  verificationRequestId: string,
  fetcher?: Fetcher,
): Promise<{ challengeId: string; verified: true }> {
  return request(
    session,
    `/v1/verification-challenges/${encodeURIComponent(challengeId)}/verify`,
    "POST",
    {
      code,
      verificationRequestId,
      source: "MANUAL_ENTRY",
    },
    fetcher,
  );
}

export function promoteClientContactProof(
  session: ClientSession,
  challengeId: string,
  fetcher?: Fetcher,
): Promise<{ id: string; status: string }> {
  return request(
    session,
    `/v1/verification-challenges/${encodeURIComponent(challengeId)}/contact-proof`,
    "POST",
    {},
    fetcher,
  );
}

export function getClientVerificationChallenge(
  session: ClientSession,
  challengeId: string,
  fetcher?: Fetcher,
): Promise<ClientVerificationChallenge> {
  return request(
    session,
    `/v1/verification-challenges/${encodeURIComponent(challengeId)}`,
    "GET",
    undefined,
    fetcher,
  );
}
