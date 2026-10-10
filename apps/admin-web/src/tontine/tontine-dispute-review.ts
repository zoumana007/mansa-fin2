import type { ControlSession } from "../auth/control-session";
import { canResolveTontineDisputes } from "./tontine-dispute-access";
import {
  TontineDisputeControlAccessError,
  type TontineDisputeAction,
} from "./tontine-dispute-control-client";

export interface DisputeReview {
  publicReference: string;
  type: string;
  status: string;
  subjectReference: string | null;
  reason: string;
  openedAt: string;
  resolvedAt: string | null;
}
export interface DisputeQueue {
  items: {
    publicReference: string;
    type: string;
    status: string;
    openedAt: string;
    tontine: { publicReference: string; name: string; countryCode: string; environment: string };
  }[];
  nextCursor: string | null;
}
export async function listDisputeQueue(
  session: ControlSession,
  filters: {
    environment: string;
    countryCode?: string;
    status?: string;
    search?: string;
    cursor?: string;
  },
  fetcher: typeof fetch = fetch,
): Promise<DisputeQueue> {
  if (!canResolveTontineDisputes(session.access))
    throw new TontineDisputeControlAccessError("Consultation non autorisée");
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/review/disputes?${new URLSearchParams(filters).toString()}`,
    {
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      headers: { authorization: `Bearer ${session.accessToken}` },
    },
  );
  if (!response.ok) throw new Error("La liste des litiges n’est pas accessible.");
  return (await response.json()) as DisputeQueue;
}
export const disputeActionLabels: Record<TontineDisputeAction, string> = {
  TRIAGE: "Qualifier le litige",
  REQUEST_EVIDENCE: "Demander des preuves",
  BEGIN_REVIEW: "Commencer la revue",
  RESOLVE: "Résoudre le litige",
  ALLOW_APPEAL: "Autoriser l’appel",
  FINALIZE: "Clore définitivement",
};
export function disputeReviewActions(status: string): TontineDisputeAction[] {
  switch (status) {
    case "OPEN":
      return ["TRIAGE"];
    case "TRIAGED":
      return ["REQUEST_EVIDENCE", "BEGIN_REVIEW"];
    case "EVIDENCE_REQUESTED":
      return ["BEGIN_REVIEW"];
    case "UNDER_REVIEW":
      return ["RESOLVE"];
    case "RESOLVED":
      return ["ALLOW_APPEAL", "FINALIZE"];
    case "APPEAL_ALLOWED":
      return ["FINALIZE"];
    default:
      return [];
  }
}
export async function readDisputeReview(
  session: ControlSession,
  group: string,
  dispute: string,
  fetcher: typeof fetch = fetch,
): Promise<DisputeReview> {
  if (!canResolveTontineDisputes(session.access))
    throw new TontineDisputeControlAccessError("Consultation non autorisée");
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(group)}/disputes/${encodeURIComponent(dispute)}/review`,
    {
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      headers: { authorization: `Bearer ${session.accessToken}` },
    },
  );
  if (!response.ok) throw new Error("Le litige n’est pas accessible.");
  const payload: unknown = await response.json();
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("publicReference" in payload) ||
    payload.publicReference !== dispute ||
    !("status" in payload) ||
    typeof payload.status !== "string" ||
    ![
      "OPEN",
      "TRIAGED",
      "EVIDENCE_REQUESTED",
      "UNDER_REVIEW",
      "RESOLVED",
      "APPEAL_ALLOWED",
      "FINAL",
    ].includes(payload.status) ||
    !("reason" in payload) ||
    typeof payload.reason !== "string" ||
    !("type" in payload) ||
    typeof payload.type !== "string" ||
    !("openedAt" in payload) ||
    typeof payload.openedAt !== "string" ||
    !Number.isFinite(Date.parse(payload.openedAt)) ||
    !("subjectReference" in payload) ||
    (payload.subjectReference !== null && typeof payload.subjectReference !== "string") ||
    !("resolvedAt" in payload) ||
    (payload.resolvedAt !== null &&
      (typeof payload.resolvedAt !== "string" || !Number.isFinite(Date.parse(payload.resolvedAt))))
  )
    throw new Error("Réponse de litige invalide.");
  return payload as DisputeReview;
}
