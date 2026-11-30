import type { ControlSession } from "../auth/control-session";

export interface AddressModeConfiguration {
  id: string;
  countryCode: string;
  version: number;
  status: "DRAFT" | "REVIEW" | "APPROVED" | "PUBLISHED" | "RETIRED";
  manualEntryEnabled: boolean;
  mapSelectionEnabled: boolean;
  mapStyleUrl: string | null;
  mapAttribution: string | null;
  sourceReference: string | null;
}

function can(session: ControlSession, permission: string) {
  return session.access.mfaVerified && session.access.permissions.has(permission);
}

export function canReadAddressModes(session: ControlSession) {
  return can(session, "address_mode.read");
}
export function canCreateAddressModes(session: ControlSession) {
  return can(session, "address_mode.create");
}

async function request<T>(session: ControlSession, path: string, init: RequestInit = {}) {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/admin/address-modes${path}`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
    },
  );
  if (!response.ok) throw new Error("La configuration géographique a échoué.");
  return (await response.json()) as T;
}

export function listAddressModes(session: ControlSession) {
  return request<AddressModeConfiguration[]>(session, "");
}
export function createAddressModeDraft(
  session: ControlSession,
  input: {
    countryCode: string;
    manualEntryEnabled: boolean;
    mapSelectionEnabled: boolean;
    mapStyleUrl?: string;
    mapAttribution?: string;
    sourceReference?: string;
    reason: string;
  },
) {
  return request<AddressModeConfiguration>(session, "/drafts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function transitionAddressMode(
  session: ControlSession,
  id: string,
  action: "submit" | "approve" | "publish",
  reason: string,
) {
  return request<AddressModeConfiguration>(session, `/${encodeURIComponent(id)}/${action}`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}
