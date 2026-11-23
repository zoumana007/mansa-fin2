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

export interface ClientKycProfileSnapshot {
  countryCode: string;
  level: string;
  requestedLevel: string;
  status: string;
  decisionReason: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  expiresAt: string | null;
}

export interface ClientKycRuntimeResponse {
  schemaVersion: 1;
  state: KycClientState;
  providerConfigured: boolean;
  providerCaptureAvailable: boolean;
  manualUploadAvailable?: boolean;
  profile: ClientKycProfileSnapshot | null;
  allowedActions: KycClientAction[];
  message: string;
}
