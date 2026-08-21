import type { OrganizationMemberStatus, PayOperatorRole } from "../generated/prisma/enums.js";

export interface MembershipContext {
  status: OrganizationMemberStatus;
  role: PayOperatorRole;
  validFrom: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

export function isActiveMembership(member: MembershipContext, now = new Date()): boolean {
  return (
    member.status === "ACTIVE" &&
    member.revokedAt === null &&
    member.validFrom <= now &&
    (member.expiresAt === null || member.expiresAt > now)
  );
}

export function canAccessStore(scopes: readonly { storeId: string }[], storeId: string): boolean {
  return scopes.some((scope) => scope.storeId === storeId);
}

export function canManageBindings(role: PayOperatorRole): boolean {
  return role === "OWNER" || role === "MANAGER";
}
