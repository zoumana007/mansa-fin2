import type { PersistedClientSession } from "./client-session";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface WalletSummary {
  id: string;
  status: string;
  type: string;
}

type Fetcher = typeof fetch;

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function authenticationErrorMessage(error: unknown, action: "login" | "register"): string {
  if (!(error instanceof AuthApiError)) {
    return action === "login"
      ? "Le service Mansa est inaccessible. Vérifiez votre connexion puis réessayez."
      : "Création du compte impossible pour le moment. Vérifiez votre connexion et réessayez.";
  }
  if (action === "login" && error.status === 401) {
    return "Adresse e-mail ou mot de passe incorrect.";
  }
  if (action === "register" && error.status === 400) {
    return "Vérifiez les informations saisies. Le mot de passe doit contenir au moins 12 caractères, une majuscule, une minuscule et un chiffre.";
  }
  if (action === "register" && error.status === 409) {
    return "Un compte existe déjà avec cette adresse. Connectez-vous avec le même e-mail et le même mot de passe.";
  }
  if (error.status === 429) {
    return "Trop de tentatives. Patientez un instant avant de réessayer.";
  }
  return action === "login" ? "Connexion impossible." : "Inscription impossible.";
}

function endpoint(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

async function json<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La demande d’authentification a échoué.";
    throw new AuthApiError(message, response.status);
  }
  return payload as T;
}

export async function login(
  baseUrl: string,
  input: { email: string; password: string; deviceIdentifier: string },
  fetcher: Fetcher = fetch,
): Promise<PersistedClientSession> {
  const tokens = await json<AuthTokens>(
    await fetcher(endpoint(baseUrl, "/v1/auth/login"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        device: {
          identifier: input.deviceIdentifier,
          name: "Mansa Client",
          operatingSystem: "mobile",
          applicationVersion: "0.0.1",
        },
      }),
    }),
  );
  try {
    return await completeSession(baseUrl, tokens, fetcher);
  } catch (error) {
    await revokeTokens(baseUrl, tokens.refreshToken, fetcher).catch(() => {
      // The short-lived access token expires server-side if revocation is temporarily unavailable.
    });
    throw error;
  }
}

export async function register(
  baseUrl: string,
  input: {
    email: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    password: string;
    countryCode: string;
    currencyCode: string;
    environment: string;
    locale: string;
    legalConsents: { purpose: "TERMS_OF_SERVICE" | "PRIVACY_POLICY"; policyVersion: string }[];
    deviceIdentifier: string;
  },
  fetcher: Fetcher = fetch,
): Promise<PersistedClientSession> {
  const tokens = await json<AuthTokens>(
    await fetcher(endpoint(baseUrl, "/v1/auth/register"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        username: input.username,
        password: input.password,
        countryCode: input.countryCode.toUpperCase(),
        currencyCode: input.currencyCode.toUpperCase(),
        environment: input.environment,
        locale: input.locale,
        legalConsents: input.legalConsents,
        device: {
          identifier: input.deviceIdentifier,
          name: "Mansa Client",
          operatingSystem: "mobile",
          applicationVersion: "0.0.1",
        },
      }),
    }),
  );
  return completeSession(baseUrl, tokens, fetcher);
}

export interface PasswordRecoveryChallenge {
  accepted: true;
  challengeId?: string;
  expiresAt?: string;
  maskedContact?: string;
}

export async function startPasswordRecovery(
  baseUrl: string,
  email: string,
  fetcher: Fetcher = fetch,
): Promise<PasswordRecoveryChallenge> {
  return json<PasswordRecoveryChallenge>(
    await fetcher(endpoint(baseUrl, "/v1/auth/password-recovery"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim() }),
    }),
  );
}

export async function verifyPasswordRecovery(
  baseUrl: string,
  input: { challengeId: string; code: string; verificationRequestId: string },
  fetcher: Fetcher = fetch,
): Promise<{ recoveryToken: string }> {
  return json<{ recoveryToken: string }>(
    await fetcher(endpoint(baseUrl, "/v1/auth/password-recovery/verify"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

export async function completePasswordRecovery(
  baseUrl: string,
  input: { recoveryToken: string; password: string },
  fetcher: Fetcher = fetch,
): Promise<void> {
  const response = await fetcher(endpoint(baseUrl, "/v1/auth/password-recovery/complete"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) await json<unknown>(response);
}

export async function refreshSession(
  session: PersistedClientSession,
  fetcher: Fetcher = fetch,
): Promise<PersistedClientSession> {
  const tokens = await json<AuthTokens>(
    await fetcher(endpoint(session.apiBaseUrl, "/v1/auth/refresh"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    }),
  );
  return { ...session, ...tokens, accessTokenExpiresAt: expiresAt(tokens.expiresIn) };
}

export async function logout(
  session: PersistedClientSession,
  fetcher: Fetcher = fetch,
): Promise<void> {
  await revokeTokens(session.apiBaseUrl, session.refreshToken, fetcher);
}

async function revokeTokens(
  baseUrl: string,
  refreshToken: string,
  fetcher: Fetcher,
): Promise<void> {
  const response = await fetcher(endpoint(baseUrl, "/v1/auth/logout"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok && response.status !== 401) await json<unknown>(response);
}

async function completeSession(
  baseUrl: string,
  tokens: AuthTokens,
  fetcher: Fetcher,
): Promise<PersistedClientSession> {
  const wallets = await json<WalletSummary[]>(
    await fetcher(endpoint(baseUrl, "/v1/wallets/me"), {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    }),
  );
  const wallet = wallets.find(
    (candidate) =>
      ["PENDING", "LIMITED", "ACTIVE"].includes(candidate.status) && candidate.type === "MAIN",
  );
  if (wallet === undefined)
    throw new Error("Aucun wallet principal disponible n’est associé au compte.");
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresAt: expiresAt(tokens.expiresIn),
    apiBaseUrl: baseUrl.replace(/\/$/, ""),
    payerWalletId: wallet.id,
  };
}

function expiresAt(expiresIn: number): string {
  return new Date(Date.now() + expiresIn * 1000).toISOString();
}
