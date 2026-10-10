import type { ClientSession } from "../api/client-session";
import {
  cancelClientTontineExitRequest,
  attachClientTontineDisputeEvidence,
  listClientTontineDisputeEvidence,
  getClientTontine,
  listClientTontineDisputes,
  listClientTontineExitRequests,
  listClientTontineMemberIncidents,
  openClientTontineDispute,
  reportClientTontineMemberIncident,
  requestClientTontineExit,
} from "../api/tontines";
import { listClientFinancialDocuments } from "../api/financial-documents";

export const tontineDisputeTypes = [
  ["CONTRIBUTION_CONTESTED", "Cotisation contestée"],
  ["LATE_STATUS_CONTESTED", "Retard contesté"],
  ["ROTATION_ORDER_CONTESTED", "Ordre des tours"],
  ["REPLACEMENT_CONTESTED", "Remplacement contesté"],
  ["PAYOUT_NOT_RECEIVED", "Versement non reçu"],
  ["AMOUNT_ERROR", "Erreur de montant"],
  ["SUSPECTED_FRAUD", "Suspicion de fraude"],
  ["EARLY_CLOSURE", "Clôture anticipée"],
  ["OTHER_ALLOWED", "Autre motif"],
] as const;
export type TontineSupportInput =
  | { kind: "exit"; reason: string }
  | { kind: "dispute"; type: string; reason: string; subjectReference?: string }
  | { kind: "incident"; type: "DEATH" | "INCAPACITY"; reason: string; memberHandle: string }
  | { kind: "cancel"; requestReference: string };

export async function loadTontineSupport(session: ClientSession, reference: string) {
  const [detail, exits, disputes, incidents] = await Promise.all([
    getClientTontine(session, reference),
    listClientTontineExitRequests(session, reference),
    listClientTontineDisputes(session, reference),
    listClientTontineMemberIncidents(session, reference),
  ]);
  return { detail, exits, disputes, incidents };
}
export type TontineSupportContext = Awaited<ReturnType<typeof loadTontineSupport>>;

export async function submitTontineDisputeDocument(
  session: ClientSession,
  reference: string,
  disputeReference: string,
  documentReference: string,
) {
  const [documents, disputes] = await Promise.all([
    listClientFinancialDocuments(session),
    listClientTontineDisputes(session, reference),
  ]);
  if (!documents.some((document) => document.publicReference === documentReference))
    throw new Error("Document indisponible.");
  if (
    !disputes.some(
      (dispute) =>
        dispute.publicReference === disputeReference &&
        ["EVIDENCE_REQUESTED", "UNDER_REVIEW"].includes(dispute.status),
    )
  )
    throw new Error("Le litige ne permet plus le dépôt d’une preuve.");
  const result = await attachClientTontineDisputeEvidence(session, reference, disputeReference, {
    financialDocumentReference: documentReference,
  });
  const records = await listClientTontineDisputeEvidence(session, reference, disputeReference);
  if (
    !records.some(
      (record) =>
        record.publicReference === result.publicReference &&
        record.financialDocument.publicReference === documentReference,
    )
  )
    throw new Error("Confirmation indisponible.");
  return records;
}

export function tontineExitAssessment(value: unknown) {
  if (typeof value !== "object" || value === null) return null;
  const data = value as Record<string, unknown>;
  if (
    !(["BEFORE_FIRST_BENEFIT", "AFTER_RECEIVED_TURN"] as unknown[]).includes(data.classification) ||
    typeof data.unsettledContributionAmount !== "string" ||
    !/^\d+$/.test(data.unsettledContributionAmount) ||
    !Number.isSafeInteger(data.confirmedContributionCount) ||
    !Number.isSafeInteger(data.unsettledContributionCount) ||
    !Number.isSafeInteger(data.futureContributionCount)
  )
    return null;
  return {
    classification: data.classification as "BEFORE_FIRST_BENEFIT" | "AFTER_RECEIVED_TURN",
    unsettledContributionAmount: data.unsettledContributionAmount,
    confirmedContributionCount: data.confirmedContributionCount as number,
    unsettledContributionCount: data.unsettledContributionCount as number,
    futureContributionCount: data.futureContributionCount as number,
  };
}

export function validateTontineSupport(input: TontineSupportInput) {
  if (input.kind === "cancel") {
    if (!input.requestReference.trim()) throw new Error("La demande est obligatoire.");
    return input;
  }
  const reason = input.reason.trim();
  // Common conservative limit, also accepted by the exit endpoint.
  if (reason.length < 3 || reason.length > 500)
    throw new Error("Le motif doit contenir entre 3 et 500 caractères.");
  if (input.kind === "dispute" && !tontineDisputeTypes.some(([type]) => type === input.type))
    throw new Error("Choisissez un motif de litige.");
  if (input.kind === "incident" && !input.memberHandle.trim())
    throw new Error("Choisissez le membre concerné.");
  return { ...input, reason };
}

/** Confirm against persisted state, not the mutation response alone. */
export async function submitTontineSupport(
  session: ClientSession,
  reference: string,
  proposed: TontineSupportInput,
) {
  const input = validateTontineSupport(proposed);
  const before = await loadTontineSupport(session, reference);
  let recordReference: string;
  if (input.kind === "exit") {
    if (!["ACTIVE", "PAUSED"].includes(before.detail.status))
      throw new Error("La tontine ne permet pas cette demande de sortie.");
    recordReference = (await requestClientTontineExit(session, reference, input.reason))
      .publicReference;
  } else if (input.kind === "cancel") {
    if (
      !before.exits.some(
        (exit) => exit.publicReference === input.requestReference && exit.status === "PENDING",
      )
    )
      throw new Error("La demande a changé. Actualisez.");
    recordReference = (
      await cancelClientTontineExitRequest(session, reference, input.requestReference)
    ).publicReference;
  } else if (input.kind === "dispute") {
    recordReference = (
      await openClientTontineDispute(session, reference, {
        type: input.type,
        reason: input.reason,
        ...(input.subjectReference?.trim()
          ? { subjectReference: input.subjectReference.trim() }
          : {}),
      })
    ).publicReference;
  } else {
    if (
      !before.detail.members.some(
        (member) =>
          member.status !== "REMOVED" &&
          member.user.profile?.mansaIdentifier === input.memberHandle,
      )
    )
      throw new Error("Le membre n’est plus disponible. Actualisez.");
    recordReference = (
      await reportClientTontineMemberIncident(session, reference, input.memberHandle, {
        type: input.type,
        reason: input.reason,
      })
    ).publicReference;
  }
  const after = await loadTontineSupport(session, reference);
  const records =
    input.kind === "dispute"
      ? after.disputes
      : input.kind === "incident"
        ? after.incidents
        : after.exits;
  const persisted = records.find((record) => record.publicReference === recordReference);
  if (!persisted || (input.kind === "cancel" && persisted.status !== "CANCELLED"))
    throw new Error(
      "Confirmation persistante indisponible. Actualisez sans renouveler la demande.",
    );
  return after;
}
