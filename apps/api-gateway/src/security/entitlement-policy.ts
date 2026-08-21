export interface EntitlementGrantContext {
  code: string;
  countryCode: string | null;
  environment: string | null;
  validFrom: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

export function hasActiveEntitlements(
  grants: readonly EntitlementGrantContext[],
  required: readonly string[],
  scope: { countryCode: string; environment: string },
  now: Date,
): boolean {
  if (required.length === 0) return false;
  const active = new Set(
    grants
      .filter(
        (grant) =>
          grant.revokedAt === null &&
          grant.validFrom <= now &&
          (grant.expiresAt === null || grant.expiresAt > now) &&
          (grant.countryCode === null || grant.countryCode === scope.countryCode) &&
          (grant.environment === null || grant.environment === scope.environment),
      )
      .map(({ code }) => code),
  );
  return required.every((entitlement) => active.has(entitlement));
}
