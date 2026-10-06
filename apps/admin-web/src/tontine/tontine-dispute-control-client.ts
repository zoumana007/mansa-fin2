import type { ControlSession } from "../auth/control-session";
import { canResolveTontineDisputes } from "./tontine-dispute-access";

export type TontineDisputeAction = "TRIAGE" | "REQUEST_EVIDENCE" | "BEGIN_REVIEW" | "RESOLVE" | "ALLOW_APPEAL" | "FINALIZE";
export interface TontineDisputeTransitionResult {
  publicReference: string;
  status: string;
  resolvedAt?: string;
}
export interface TontineDisputeEvidenceForReview {
  publicReference: string;
  description: string | null;
  submittedAt: string;
  submittedBy: { profile: { firstName: string | null; mansaIdentifier: string | null } | null };
  financialDocument: { publicReference: string; documentType: string; status: string; issuedAt: string | null };
}

export class TontineDisputeControlAccessError extends Error {}

export async function transitionTontineDispute(
  session: ControlSession,
  tontineReference: string,
  disputeReference: string,
  action: TontineDisputeAction,
  note?: string,
  fetcher: typeof fetch = fetch,
): Promise<TontineDisputeTransitionResult> {
  if (!canResolveTontineDisputes(session.access)) {
    throw new TontineDisputeControlAccessError("Traitement des litiges Tontine non autorisé");
  }
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(tontineReference)}/disputes/${encodeURIComponent(disputeReference)}/review`,
    {
      method: "POST",
      cache: "no-store",
      headers: { authorization: `Bearer ${session.accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ action, ...(note === undefined ? {} : { note }) }),
    },
  );
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message = typeof payload === "object" && payload !== null && "message" in payload
      ? String(payload.message)
      : "Le litige Tontine ne peut pas être traité.";
    throw new Error(message);
  }
  return payload as TontineDisputeTransitionResult;
}

export async function listTontineDisputeEvidenceForReview(
  session: ControlSession,
  tontineReference: string,
  disputeReference: string,
  fetcher: typeof fetch = fetch,
): Promise<TontineDisputeEvidenceForReview[]> {
  if (!canResolveTontineDisputes(session.access)) {
    throw new TontineDisputeControlAccessError("Consultation des preuves Tontine non autorisée");
  }
  const response = await fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(tontineReference)}/disputes/${encodeURIComponent(disputeReference)}/evidence/review`,
    { cache: "no-store", headers: { authorization: `Bearer ${session.accessToken}` } },
  );
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("Les preuves du litige Tontine ne peuvent pas être chargées.");
  return payload as TontineDisputeEvidenceForReview[];
}
