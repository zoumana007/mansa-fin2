export interface Environment {
  MANSA_BUDGET_ALERT_SWEEP_ENABLED?: boolean;
  FINANCIAL_DOCUMENT_STORAGE_ENDPOINT?: string;
  FINANCIAL_DOCUMENT_STORAGE_BUCKET?: string;
  FINANCIAL_DOCUMENT_STORAGE_ACCESS_KEY?: string;
  FINANCIAL_DOCUMENT_STORAGE_SECRET_KEY?: string;
  ACCESS_TOKEN_SECRET: string;
  DATABASE_URL: string;
  TOKEN_HASH_SECRET: string;
  WEBAUTHN_ORIGIN: string;
  WEBAUTHN_RP_ID: string;
  PORT: number;
  TONTINE_COMPLETION_AUTOMATION_ENABLED?: boolean;
  TONTINE_COMPLETION_AUTOMATION_ACTOR_ID?: string;
  TONTINE_REFUND_AUTOMATION_ENABLED?: boolean;
  TONTINE_REFUND_AUTOMATION_ACTOR_ID?: string;
  KYC_STORAGE_ENDPOINT?: string;
  KYC_STORAGE_BUCKET?: string;
  KYC_STORAGE_ACCESS_KEY?: string;
  KYC_STORAGE_SECRET_KEY?: string;
  TONTINE_EVIDENCE_STORAGE_ENDPOINT?: string;
  TONTINE_EVIDENCE_STORAGE_BUCKET?: string;
  TONTINE_EVIDENCE_STORAGE_ACCESS_KEY?: string;
  TONTINE_EVIDENCE_STORAGE_SECRET_KEY?: string;
}

export function validateEnvironment(input: Record<string, unknown>): Environment {
  const budgetAlertSweep = input.MANSA_BUDGET_ALERT_SWEEP_ENABLED;
  if (budgetAlertSweep !== undefined && budgetAlertSweep !== "true" && budgetAlertSweep !== "false")
    throw new Error("MANSA_BUDGET_ALERT_SWEEP_ENABLED must be true or false");
  const completionEnabled = input.TONTINE_COMPLETION_AUTOMATION_ENABLED;
  const completionActor = input.TONTINE_COMPLETION_AUTOMATION_ACTOR_ID;
  if (
    completionEnabled !== undefined &&
    completionEnabled !== "true" &&
    completionEnabled !== "false"
  )
    throw new Error("TONTINE_COMPLETION_AUTOMATION_ENABLED must be true or false");
  if (
    (completionActor !== undefined &&
      (typeof completionActor !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
          completionActor,
        ))) ||
    (completionEnabled === "true" && completionActor === undefined)
  )
    throw new Error("Tontine completion automation requires an explicitly provisioned actor UUID");
  const refundAutomation = input.TONTINE_REFUND_AUTOMATION_ENABLED;
  const refundActor = input.TONTINE_REFUND_AUTOMATION_ACTOR_ID;
  if (refundAutomation !== undefined && refundAutomation !== "true" && refundAutomation !== "false")
    throw new Error("TONTINE_REFUND_AUTOMATION_ENABLED must be true or false");
  if (
    (refundActor !== undefined &&
      (typeof refundActor !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
          refundActor,
        ))) ||
    (refundAutomation === "true" && refundActor === undefined)
  )
    throw new Error("Tontine refund automation requires an explicitly provisioned actor UUID");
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

  const kycStorageKeys = [
    "KYC_STORAGE_ENDPOINT",
    "KYC_STORAGE_BUCKET",
    "KYC_STORAGE_ACCESS_KEY",
    "KYC_STORAGE_SECRET_KEY",
  ] as const;
  const kycStorageValues = kycStorageKeys.map((key) => input[key]);
  const configuredKycStorageValues = kycStorageValues.filter(
    (value) => typeof value === "string" && value.trim().length > 0,
  );
  if (
    configuredKycStorageValues.length > 0 &&
    configuredKycStorageValues.length !== kycStorageKeys.length
  ) {
    throw new Error(
      "KYC storage must be configured with endpoint, bucket and both access credentials",
    );
  }
  if (
    kycStorageValues.some(
      (value) => value !== undefined && (typeof value !== "string" || value.trim().length === 0),
    )
  ) {
    throw new Error("KYC storage configuration values must be non-empty strings");
  }
  const kycStorageConfigured = configuredKycStorageValues.length === kycStorageKeys.length;
  const evidenceKeys = [
    "TONTINE_EVIDENCE_STORAGE_ENDPOINT",
    "TONTINE_EVIDENCE_STORAGE_BUCKET",
    "TONTINE_EVIDENCE_STORAGE_ACCESS_KEY",
    "TONTINE_EVIDENCE_STORAGE_SECRET_KEY",
  ] as const;
  const evidenceValues = evidenceKeys.map((key) => input[key]);
  const evidenceConfigured = evidenceValues.some((value) => value !== undefined);
  if (
    evidenceConfigured &&
    evidenceValues.some((value) => typeof value !== "string" || !value.trim())
  )
    throw new Error("Tontine evidence storage requires endpoint, bucket and both credentials");
  if (evidenceConfigured) {
    const endpoint = new URL(input.TONTINE_EVIDENCE_STORAGE_ENDPOINT as string);
    if (
      endpoint.username ||
      endpoint.password ||
      (!/^https:$/.test(endpoint.protocol) &&
        !(
          endpoint.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)
        ))
    )
      throw new Error(
        "Tontine evidence storage requires HTTPS outside loopback and no credentials in the URL",
      );
  }

  return {
    ...(budgetAlertSweep === undefined
      ? {}
      : { MANSA_BUDGET_ALERT_SWEEP_ENABLED: budgetAlertSweep === "true" }),
    ...validateFinancialDocumentStorage(input),
    ...(refundAutomation !== undefined
      ? { TONTINE_REFUND_AUTOMATION_ENABLED: refundAutomation === "true" }
      : {}),
    ...(typeof refundActor === "string" ? { TONTINE_REFUND_AUTOMATION_ACTOR_ID: refundActor } : {}),
    ACCESS_TOKEN_SECRET: input.ACCESS_TOKEN_SECRET as string,
    DATABASE_URL: input.DATABASE_URL,
    TOKEN_HASH_SECRET: input.TOKEN_HASH_SECRET as string,
    WEBAUTHN_ORIGIN: webAuthnOrigin.origin,
    WEBAUTHN_RP_ID: webAuthnRpId,
    PORT: port,
    ...(completionEnabled === undefined
      ? {}
      : { TONTINE_COMPLETION_AUTOMATION_ENABLED: completionEnabled === "true" }),
    ...(typeof completionActor === "string"
      ? { TONTINE_COMPLETION_AUTOMATION_ACTOR_ID: completionActor }
      : {}),
    ...(evidenceConfigured
      ? {
          TONTINE_EVIDENCE_STORAGE_ENDPOINT: (
            input.TONTINE_EVIDENCE_STORAGE_ENDPOINT as string
          ).trim(),
          TONTINE_EVIDENCE_STORAGE_BUCKET: (input.TONTINE_EVIDENCE_STORAGE_BUCKET as string).trim(),
          TONTINE_EVIDENCE_STORAGE_ACCESS_KEY: (
            input.TONTINE_EVIDENCE_STORAGE_ACCESS_KEY as string
          ).trim(),
          TONTINE_EVIDENCE_STORAGE_SECRET_KEY: input.TONTINE_EVIDENCE_STORAGE_SECRET_KEY as string,
        }
      : {}),
    ...(kycStorageConfigured
      ? {
          KYC_STORAGE_ENDPOINT: (input.KYC_STORAGE_ENDPOINT as string).trim(),
          KYC_STORAGE_BUCKET: (input.KYC_STORAGE_BUCKET as string).trim(),
          KYC_STORAGE_ACCESS_KEY: (input.KYC_STORAGE_ACCESS_KEY as string).trim(),
          KYC_STORAGE_SECRET_KEY: input.KYC_STORAGE_SECRET_KEY as string,
        }
      : {}),
  };
}

function validateFinancialDocumentStorage(input: Record<string, unknown>): Partial<Environment> {
  const keys = [
    "FINANCIAL_DOCUMENT_STORAGE_ENDPOINT",
    "FINANCIAL_DOCUMENT_STORAGE_BUCKET",
    "FINANCIAL_DOCUMENT_STORAGE_ACCESS_KEY",
    "FINANCIAL_DOCUMENT_STORAGE_SECRET_KEY",
  ] as const;
  if (keys.every((key) => input[key] === undefined)) return {};
  if (keys.some((key) => typeof input[key] !== "string" || !input[key].trim())) {
    throw new Error("Financial document storage requires endpoint, bucket and both credentials");
  }
  let endpoint: URL;
  try {
    endpoint = new URL((input.FINANCIAL_DOCUMENT_STORAGE_ENDPOINT as string).trim());
  } catch {
    throw new Error("Financial document storage endpoint is invalid");
  }
  if (
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    (endpoint.protocol !== "https:" &&
      !(
        endpoint.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)
      ))
  ) {
    throw new Error(
      "Financial document storage requires HTTPS outside loopback and a private endpoint",
    );
  }
  return {
    FINANCIAL_DOCUMENT_STORAGE_ENDPOINT: endpoint.toString().replace(/\/$/, ""),
    FINANCIAL_DOCUMENT_STORAGE_BUCKET: (input.FINANCIAL_DOCUMENT_STORAGE_BUCKET as string).trim(),
    FINANCIAL_DOCUMENT_STORAGE_ACCESS_KEY: (
      input.FINANCIAL_DOCUMENT_STORAGE_ACCESS_KEY as string
    ).trim(),
    FINANCIAL_DOCUMENT_STORAGE_SECRET_KEY: input.FINANCIAL_DOCUMENT_STORAGE_SECRET_KEY as string,
  };
}
