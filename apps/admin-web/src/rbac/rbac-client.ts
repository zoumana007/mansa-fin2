import type { AdminAccessContext } from "../auth/access-policy";
import type { ControlSession } from "../auth/control-session";

export interface ControlPermission {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

export interface ControlRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: string;
  permissions: { permission: ControlPermission }[];
  _count: { assignments: number };
}

export const RBAC_ACCESS = {
  permissionRead: "rbac.permission.read",
  roleRead: "rbac.role.read",
} as const;

export function canReadRoles(access: AdminAccessContext): boolean {
  return access.authenticated && access.mfaVerified && access.permissions.has(RBAC_ACCESS.roleRead);
}

export function canReadPermissions(access: AdminAccessContext): boolean {
  return (
    access.authenticated && access.mfaVerified && access.permissions.has(RBAC_ACCESS.permissionRead)
  );
}

async function request<T>(
  session: ControlSession,
  path: string,
  fetcher: typeof fetch,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/admin${path}`, {
    cache: "no-store",
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  if (!response.ok) throw new Error("Les données RBAC ne peuvent pas être chargées.");
  return (await response.json()) as T;
}

export function listControlRoles(session: ControlSession, fetcher: typeof fetch = fetch) {
  if (!canReadRoles(session.access)) throw new Error("Consultation des rôles non autorisée.");
  return request<ControlRole[]>(session, "/roles", fetcher);
}

export function listControlPermissions(session: ControlSession, fetcher: typeof fetch = fetch) {
  if (!canReadPermissions(session.access))
    throw new Error("Consultation des permissions non autorisée.");
  return request<ControlPermission[]>(session, "/permissions", fetcher);
}
