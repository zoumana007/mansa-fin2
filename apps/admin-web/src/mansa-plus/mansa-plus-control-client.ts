import type { ControlSession } from "../auth/control-session";

export type MansaPlusSnapshotStatus =
  "DRAFT" | "CONTENT_REVIEW" | "RULE_VALIDATION" | "PREVIEW" | "PUBLISHED";
export interface MansaPlusSnapshotSummary {
  countryCode: string;
  createdAt: string;
  id: string;
  locale: string;
  publishedAt: string | null;
  status: MansaPlusSnapshotStatus;
  updatedAt: string;
  validFrom: string;
  validUntil: string | null;
  version: number;
}
interface SnapshotInput {
  countryCode: string;
  locale: string;
  reason: string;
  sections: unknown[];
  validFrom: string;
  validUntil?: string;
}
function can(session: ControlSession, permission: string) {
  return session.access.mfaVerified && session.access.permissions.has(permission);
}
export function canReadMansaPlus(session: ControlSession) {
  return can(session, "mansa_plus.snapshot.read");
}
export function canCreateMansaPlus(session: ControlSession) {
  return can(session, "mansa_plus.snapshot.create");
}
async function request<T>(session: ControlSession, path: string, init: RequestInit = {}) {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/admin/mansa-plus/snapshots${path}`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
    },
  );
  if (!response.ok) throw new Error("La publication Mansa+ a échoué.");
  return (await response.json()) as T;
}
export function listMansaPlusSnapshots(session: ControlSession) {
  return request<MansaPlusSnapshotSummary[]>(session, "");
}
export function createMansaPlusDraft(session: ControlSession, input: SnapshotInput) {
  return request<MansaPlusSnapshotSummary>(session, "/drafts", {
    body: JSON.stringify(input),
    method: "POST",
  });
}
export function transitionMansaPlusSnapshot(
  session: ControlSession,
  id: string,
  action: "submit" | "review" | "approve" | "publish",
  reason: string,
) {
  return request<MansaPlusSnapshotSummary>(session, `/${encodeURIComponent(id)}/${action}`, {
    body: JSON.stringify({ reason }),
    method: "POST",
  });
}
