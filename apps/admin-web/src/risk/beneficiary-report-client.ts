import type { ControlSession } from "../auth/control-session";
export interface BeneficiaryReport {
  id: string;
  publicReference: string;
  beneficiaryId: string;
  reporterUserId: string;
  reason: string;
  status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "DISMISSED";
  resolutionNote: string | null;
  createdAt: string;
}
async function request<T>(session: ControlSession, path: string, init: RequestInit = {}) {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/transfers/beneficiary-reports${path}`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        ...(init.body ? { "content-type": "application/json" } : {}),
      },
      cache: "no-store",
    },
  );
  if (!response.ok) throw new Error("Le dossier de signalement ne peut pas être traité.");
  return (await response.json()) as T;
}
export function canReadReports(session: ControlSession) {
  return (
    session.access.mfaVerified && session.access.permissions.has("transfer.beneficiary-report.read")
  );
}
export function canManageReports(session: ControlSession) {
  return (
    session.access.mfaVerified &&
    session.access.permissions.has("transfer.beneficiary-report.manage")
  );
}
export function listBeneficiaryReports(session: ControlSession) {
  if (!canReadReports(session)) throw new Error("Consultation non autorisée.");
  return request<BeneficiaryReport[]>(session, "");
}
export function updateBeneficiaryReport(
  session: ControlSession,
  id: string,
  input: { status: Exclude<BeneficiaryReport["status"], "OPEN">; resolutionNote?: string },
) {
  if (!canManageReports(session)) throw new Error("Modification non autorisée.");
  return request<BeneficiaryReport>(session, `/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
