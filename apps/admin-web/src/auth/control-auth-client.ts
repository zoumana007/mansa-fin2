import type { AdminAccessContext } from "./access-policy";
import type { ControlSession } from "./control-session";

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface ServerAccessContext {
  authenticated: true;
  authenticationAssurance: "PASSWORD" | "MFA" | "PHISHING_RESISTANT";
  mfaVerified: boolean;
  mfaVerifiedAt: string | null;
  expiresAt: string;
  permissions: string[];
}

interface PasskeyOptions {
  challengeId: string;
  expiresAt: string;
  options: unknown;
}

type Fetcher = typeof fetch;

function endpoint(apiBaseUrl: string, path: string): string {
  return `${apiBaseUrl.replace(/\/$/, "")}${path}`;
}

async function parse<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error("Authentification MANSA Control impossible.");
  return (await response.json()) as T;
}

async function loadAccess(
  apiBaseUrl: string,
  accessToken: string,
  fetcher: Fetcher,
): Promise<AdminAccessContext> {
  const context = await parse<ServerAccessContext>(
    await fetcher(endpoint(apiBaseUrl, "/v1/identity/access/me"), {
      cache: "no-store",
      headers: { authorization: `Bearer ${accessToken}` },
    }),
  );
  return {
    authenticated: context.authenticated,
    mfaVerified: context.mfaVerified,
    permissions: new Set(context.permissions),
  };
}

export async function loginControl(
  apiBaseUrl: string,
  input: {
    email: string;
    password: string;
    device: {
      identifier: string;
      name?: string;
      operatingSystem?: string;
      applicationVersion?: string;
    };
  },
  fetcher: Fetcher = fetch,
): Promise<ControlSession> {
  const tokens = await parse<AuthTokens>(
    await fetcher(endpoint(apiBaseUrl, "/v1/auth/login"), {
      method: "POST",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  return {
    apiBaseUrl,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    access: await loadAccess(apiBaseUrl, tokens.accessToken, fetcher),
  };
}

export async function stepUpControlWithPasskey<TResponse>(
  session: ControlSession,
  runCeremony: (options: unknown) => Promise<TResponse>,
  fetcher: Fetcher = fetch,
): Promise<ControlSession> {
  const headers = { authorization: `Bearer ${session.accessToken}` };
  const challenge = await parse<PasskeyOptions>(
    await fetcher(endpoint(session.apiBaseUrl, "/v1/identity/passkeys/authentication/options"), {
      method: "POST",
      cache: "no-store",
      headers,
    }),
  );
  const response = await runCeremony(challenge.options);
  await parse(
    await fetcher(endpoint(session.apiBaseUrl, "/v1/identity/passkeys/authentication/verify"), {
      method: "POST",
      cache: "no-store",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ challengeId: challenge.challengeId, response }),
    }),
  );
  return {
    ...session,
    access: await loadAccess(session.apiBaseUrl, session.accessToken, fetcher),
  };
}
