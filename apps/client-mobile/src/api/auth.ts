import type { PersistedClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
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

class AuthWalletSetupError extends Error {}

export function authenticationErrorMessage(error: unknown, action: "login" | "register"): string {
  if (error instanceof AuthWalletSetupError) {
    return action === "register"
      ? "Compte créé, mais l’ouverture du portefeuille n’a pas été confirmée. Essayez de vous connecter sans recréer le compte."
      : "Identifiants acceptés, mais le portefeuille n’est pas accessible. Réessayez dans un instant.";
  }
  if (!(error instanceof AuthApiError)) {
    return action === "login"
      ? "Le service Mansa est inaccessible. Vérifiez votre connexion puis réessayez."
      : "Création du compte impossible pour le moment. Vérifiez votre connexion et réessayez.";
  }
  if (action === "login" && error.status === 401) {
    return "Adresse e-mail ou mot de passe incorrect.";
  }
  if (action === "login" && error.status === 400) {
    return "Demande de connexion invalide. Vérifiez le format de l’adresse e-mail et la longueur du mot de passe (12 à 128 caractères).";
  }
  if (action === "login" && error.status === 403) {
    return "Le serveur a refusé la connexion à cet espace.";
  }
  if (action === "login" && error.status >= 500) {
    return "Le serveur a rencontré une erreur pendant la connexion.";
  }
  if (action === "register" && error.status === 400) {
    return "Vérifiez les informations saisies. Le mot de passe doit contenir au moins 12 caractères, une majuscule, une minuscule et un chiffre.";
  }
  if (action === "register" && error.status === 409) {
    return "Cette adresse e-mail ou cet identifiant est déjà utilisé. Si vous avez déjà un compte, connectez-vous.";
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
  if (!response.ok) {
    throw new AuthApiError("La demande d’authentification a échoué.", response.status);
  }
  const payload: unknown = await response.json();
  return payload as T;
}

function authRequest<T>(
  fetcher: Fetcher,
  url: string,
  init: RequestInit,
  decode: (response: Response) => Promise<T>,
) {
  return withDocumentRequestDeadline(async (signal) =>
    decode(await fetcher(url, { ...init, signal, cache: "no-store", redirect: "error" })),
  );
}

async function authTokens(response: Response): Promise<AuthTokens> {
  const data = await json<unknown>(response);
  if (
    data === null ||
    typeof data !== "object" ||
    !("accessToken" in data) ||
    typeof data.accessToken !== "string" ||
    data.accessToken.length === 0 ||
    !("refreshToken" in data) ||
    typeof data.refreshToken !== "string" ||
    data.refreshToken.length === 0 ||
    !("expiresIn" in data) ||
    typeof data.expiresIn !== "number" ||
    !Number.isSafeInteger(data.expiresIn) ||
    data.expiresIn <= 0 ||
    !Number.isFinite(Date.now() + data.expiresIn * 1000) ||
    data.expiresIn > 8_640_000_000
  )
    throw new Error("La session reçue n’a pas pu être vérifiée.");
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    expiresIn: data.expiresIn,
  };
}

export async function login(
  baseUrl: string,
  input: { email: string; password: string; deviceIdentifier: string },
  fetcher: Fetcher = fetch,
): Promise<PersistedClientSession> {
  const tokens = await authRequest(
    fetcher,
    endpoint(baseUrl, "/v1/auth/login"),
    {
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
    },
    authTokens,
  );
  try {
    return await completeSession(baseUrl, tokens, fetcher);
  } catch {
    void revokeTokens(baseUrl, tokens.refreshToken, fetcher).catch(() => {
      // The short-lived access token expires server-side if revocation is temporarily unavailable.
    });
    throw new AuthWalletSetupError("Aucun wallet principal disponible ou accessible.");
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
  const tokens = await authRequest(
    fetcher,
    endpoint(baseUrl, "/v1/auth/register"),
    {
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
    },
    authTokens,
  );
  try {
    return await completeSession(baseUrl, tokens, fetcher);
  } catch {
    void revokeTokens(baseUrl, tokens.refreshToken, fetcher).catch(() => undefined);
    throw new AuthWalletSetupError("Aucun wallet principal disponible ou accessible.");
  }
}

export interface PasswordRecoveryChallenge {
  accepted: true;
  challengeId: string;
}

export async function startPasswordRecovery(
  baseUrl: string,
  email: string,
  fetcher: Fetcher = fetch,
): Promise<PasswordRecoveryChallenge> {
  return authRequest(
    fetcher,
    endpoint(baseUrl, "/v1/auth/password-recovery"),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim() }),
    },
    async (response) => {
      const data = await json<unknown>(response);
      if (
        typeof data !== "object" ||
        data === null ||
        !("accepted" in data) ||
        data.accepted !== true ||
        !("challengeId" in data) ||
        typeof data.challengeId !== "string" ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.challengeId)
      )
        throw new Error("La demande de récupération n’a pas pu être confirmée.");
      return { accepted: true, challengeId: data.challengeId };
    },
  );
}

export async function verifyPasswordRecovery(
  baseUrl: string,
  input: { challengeId: string; code: string; verificationRequestId: string },
  fetcher: Fetcher = fetch,
): Promise<{ recoveryToken: string }> {
  return authRequest(
    fetcher,
    endpoint(baseUrl, "/v1/auth/password-recovery/verify"),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    async (response) => {
      const data = await json<unknown>(response);
      if (
        typeof data !== "object" ||
        data === null ||
        !("recoveryToken" in data) ||
        typeof data.recoveryToken !== "string" ||
        data.recoveryToken.length === 0
      )
        throw new Error("Le jeton de récupération est invalide.");
      return { recoveryToken: data.recoveryToken };
    },
  );
}

export async function completePasswordRecovery(
  baseUrl: string,
  input: { recoveryToken: string; password: string },
  fetcher: Fetcher = fetch,
): Promise<void> {
  await authRequest(
    fetcher,
    endpoint(baseUrl, "/v1/auth/password-recovery/complete"),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    async (response) => {
      if (!response.ok) await json<unknown>(response);
    },
  );
}

export async function refreshSession(
  session: PersistedClientSession,
  fetcher: Fetcher = fetch,
): Promise<PersistedClientSession> {
  const tokens = await authRequest(
    fetcher,
    endpoint(session.apiBaseUrl, "/v1/auth/refresh"),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    },
    authTokens,
  );
  return {
    ...session,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresAt: expiresAt(tokens.expiresIn),
  };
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
  await authRequest(
    fetcher,
    endpoint(baseUrl, "/v1/auth/logout"),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    },
    async (response) => {
      if (!response.ok && response.status !== 401) await json<unknown>(response);
    },
  );
}

async function completeSession(
  baseUrl: string,
  tokens: AuthTokens,
  fetcher: Fetcher,
): Promise<PersistedClientSession> {
  const wallets = await authRequest(
    fetcher,
    endpoint(baseUrl, "/v1/wallets/me"),
    {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    },
    json<unknown>,
  );
  const wallet = Array.isArray(wallets)
    ? (wallets as unknown[]).find(
        (candidate): candidate is { id: string } =>
          typeof candidate === "object" &&
          candidate !== null &&
          "type" in candidate &&
          candidate.type === "MAIN" &&
          "id" in candidate &&
          typeof candidate.id === "string" &&
          candidate.id.trim() !== "" &&
          "status" in candidate &&
          typeof candidate.status === "string" &&
          ["PENDING", "LIMITED", "ACTIVE"].includes(candidate.status),
      )
    : undefined;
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
