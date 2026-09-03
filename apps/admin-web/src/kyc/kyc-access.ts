import type { AdminAccessContext } from "../auth/access-policy";
import { canAccessAdmin } from "../auth/access-policy";

export const CONTROL_KYC_PERMISSIONS = {
  read: "kyc.read",
  review: "kyc.review",
  auditRead: "kyc.audit.read",
} as const;

export function canReadKyc(context: AdminAccessContext): boolean {
  return canAccessAdmin(context) && context.permissions.has(CONTROL_KYC_PERMISSIONS.read);
}

export function canReviewKyc(context: AdminAccessContext): boolean {
  return canAccessAdmin(context) && context.permissions.has(CONTROL_KYC_PERMISSIONS.review);
}

export function canReadKycAudit(context: AdminAccessContext): boolean {
  return canAccessAdmin(context) && context.permissions.has(CONTROL_KYC_PERMISSIONS.auditRead);
}
