export type AuthenticationAssurance = "PASSWORD" | "MFA" | "PHISHING_RESISTANT";

export const hasMfaAssurance = (
  assurance: AuthenticationAssurance,
  verifiedAt: Date | null,
  now = new Date(),
): boolean => assurance !== "PASSWORD" && verifiedAt !== null && verifiedAt <= now;
