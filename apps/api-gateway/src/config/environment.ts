export interface Environment {
  ACCESS_TOKEN_SECRET: string;
  DATABASE_URL: string;
  TOKEN_HASH_SECRET: string;
  WEBAUTHN_ORIGIN: string;
  WEBAUTHN_RP_ID: string;
  PORT: number;
  KYC_STORAGE_ENDPOINT?: string;
  KYC_STORAGE_BUCKET?: string;
  KYC_STORAGE_ACCESS_KEY?: string;
  KYC_STORAGE_SECRET_KEY?: string;
}

export function validateEnvironment(input: Record<string, unknown>): Environment {
  const secrets = ["ACCESS_TOKEN_SECRET", "TOKEN_HASH_SECRET"] as const;
  for (const key of secrets) {
    if (typeof input[key] !== "string" || input[key].length < 32) {
      throw new Error(`${key} must contain at least 32 characters`);
    }
  }
  if (typeof input.DATABASE_URL !== "string" || input.DATABASE_URL.length === 0) {
    throw new Error("DATABASE_URL is required");
  }
  if (typeof input.WEBAUTHN_RP_ID !== "string" || input.WEBAUTHN_RP_ID.length === 0) {
    throw new Error("WEBAUTHN_RP_ID is required");
  }
  const webAuthnRpId = input.WEBAUTHN_RP_ID.trim().toLowerCase();
  if (webAuthnRpId.includes(":") || webAuthnRpId.includes("/")) {
    throw new Error("WEBAUTHN_RP_ID must be a domain without scheme or path");
  }
  if (typeof input.WEBAUTHN_ORIGIN !== "string") throw new Error("WEBAUTHN_ORIGIN is required");
  const webAuthnOrigin = new URL(input.WEBAUTHN_ORIGIN);
  if (!/^https:$/.test(webAuthnOrigin.protocol) && webAuthnOrigin.hostname !== "localhost") {
    throw new Error("WEBAUTHN_ORIGIN must use HTTPS outside localhost");
  }
  if (
    webAuthnOrigin.hostname !== webAuthnRpId &&
    !webAuthnOrigin.hostname.endsWith(`.${webAuthnRpId}`)
  ) {
    throw new Error("WEBAUTHN_RP_ID must match the WebAuthn origin domain");
  }

  const port = Number(input.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("PORT must be a valid TCP port");
  }

  return {
    ACCESS_TOKEN_SECRET: input.ACCESS_TOKEN_SECRET as string,
    DATABASE_URL: input.DATABASE_URL,
    TOKEN_HASH_SECRET: input.TOKEN_HASH_SECRET as string,
    WEBAUTHN_ORIGIN: webAuthnOrigin.origin,
    WEBAUTHN_RP_ID: webAuthnRpId,
    PORT: port,
  };
}
