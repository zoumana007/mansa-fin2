import type { ControlSession } from "../auth/control-session";
import { canReviewTontineMemberIncidents } from "./tontine-dispute-access";
import {
  TontineDisputeControlAccessError,
  type TontineMemberIncidentAction,
} from "./tontine-dispute-control-client";

export interface IncidentQueueItem {
  publicReference: string;
  type: string;
  status: string;
  reportedAt: string;
  tontine: { publicReference: string; name: string; countryCode: string; environment: string };
  _count: { evidence: number };
}
export interface IncidentQueue {
  items: IncidentQueueItem[];
  nextCursor: string | null;
}
export interface IncidentReview {
  publicReference: string;
  type: string;
  status: string;
  reason: string;
  reportedAt: string;
}
export function incidentReviewActions(status: string): TontineMemberIncidentAction[] {
  switch (status) {
    case "REPORTED":
      return ["REQUEST_EVIDENCE", "BEGIN_REVIEW"];
    case "EVIDENCE_REQUIRED":
      return ["BEGIN_REVIEW"];
    case "UNDER_REVIEW":
      return ["APPROVE", "REJECT"];
    case "APPROVED":
    case "REJECTED":
      return ["CLOSE"];
    default:
      return [];
  }
}
async function read<T>(session: ControlSession, path: string, fetcher: typeof fetch): Promise<T> {
  if (!canReviewTontineMemberIncidents(session.access))
    throw new TontineDisputeControlAccessError("Consultation non autorisée");
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${path}`, {
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  if (!response.ok) throw new Error("Le dossier ne peut pas être chargé.");
  return (await response.json()) as T;
}
export function listIncidentQueue(
  session: ControlSession,
  filters: { environment: string; countryCode?: string; status?: string; cursor?: string },
  fetcher: typeof fetch = fetch,
) {
  const query = new URLSearchParams(filters);
  return read<IncidentQueue>(session, `review/member-incidents?${query.toString()}`, fetcher);
}
export function readIncidentReview(
  session: ControlSession,
  group: string,
  incident: string,
  fetcher: typeof fetch = fetch,
) {
  return read<IncidentReview>(
    session,
    `${encodeURIComponent(group)}/member-incidents/${encodeURIComponent(incident)}/review`,
    fetcher,
  );
}
