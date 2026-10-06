import type { AdminAccessContext } from "../auth/access-policy";

export const TONTINE_DISPUTE_ACCESS = {
  resolve: "tontine.admin.resolve_dispute",
} as const;

export function canResolveTontineDisputes(access: AdminAccessContext): boolean {
  return access.authenticated && access.mfaVerified && access.permissions.has(TONTINE_DISPUTE_ACCESS.resolve);
}
