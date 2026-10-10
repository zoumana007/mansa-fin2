import type { ClientSession } from "../api/client-session";
import {
  getClientTontine,
  listClientTontineDecisions,
  listClientTontineExitRequests,
  listClientTontineParticipationShares,
  getClientTontineReplacementReadiness,
  proposeClientTontineReplacement,
  voteClientTontineDecision,
  executeClientTontineReplacement,
  listClientTontineDisputes,
  validTontineReplacementReadiness,
  type ClientTontineDecisionRecord,
  type ClientTontineReplacementReadiness,
} from "../api/tontines";
import { tontineInvitationInput } from "./tontine-invitations";
import { tontineVoteProgress } from "./tontine-rotation";

export async function loadTontineReplacement(
  session: ClientSession,
  reference: string,
  fetcher?: typeof fetch,
) {
  const [detail, exits, decisions, shares] = await Promise.all([
    getClientTontine(session, reference, fetcher),
    listClientTontineExitRequests(session, reference, fetcher),
    listClientTontineDecisions(session, reference, fetcher),
    listClientTontineParticipationShares(session, reference, fetcher),
  ]);
  if (detail.publicReference !== reference)
    throw new Error("La tontine reçue ne correspond pas à la demande.");
  return {
    detail,
    exits,
    shares,
    decisions: decisions.filter((decision) => decision.type === "MEMBER_REPLACEMENT"),
  };
}
export type TontineReplacementContext = Awaited<ReturnType<typeof loadTontineReplacement>>;
export interface TontineReplacementProposal {
  exitReference: string;
  candidateHandle: string;
  expiresAt: string;
}
export function replacementCreator(context: TontineReplacementContext, handle: string | null) {
  return (
    handle !== null &&
    context.detail.members.some(
      (member) =>
        member.role === "CREATOR" &&
        member.status === "ACTIVE" &&
        member.user.profile?.mansaIdentifier === handle,
    )
  );
}
export function replacementPayload(decision: ClientTontineDecisionRecord) {
  const data = decision.payload;
  if (
    decision.type !== "MEMBER_REPLACEMENT" ||
    typeof data !== "object" ||
    data === null ||
    !("candidateHandle" in data) ||
    !("exitRequestReference" in data) ||
    typeof data.candidateHandle !== "string" ||
    typeof data.exitRequestReference !== "string"
  )
    return null;
  return { candidateHandle: data.candidateHandle, exitReference: data.exitRequestReference };
}
export function replacementCanVote(
  context: TontineReplacementContext,
  handle: string | null,
  decision: ClientTontineDecisionRecord,
  now = Date.now(),
) {
  return (
    handle !== null &&
    context.detail.members.some(
      (member) => member.status === "ACTIVE" && member.user.profile?.mansaIdentifier === handle,
    ) &&
    ["ACTIVE", "PAUSED"].includes(context.detail.status) &&
    decision.type === "MEMBER_REPLACEMENT" &&
    decision.status === "VOTING" &&
    decision.myVote === null &&
    Date.parse(decision.expiresAt) > now &&
    replacementPayload(decision) !== null &&
    tontineVoteProgress(decision) !== null
  );
}
export function prepareReplacement(
  context: TontineReplacementContext,
  handle: string | null,
  proposal: TontineReplacementProposal,
  now = Date.now(),
) {
  if (!replacementCreator(context, handle) || !["ACTIVE", "PAUSED"].includes(context.detail.status))
    throw new Error("Seul le créateur actif peut proposer un remplacement.");
  if (
    !context.exits.some(
      (exit) => exit.publicReference === proposal.exitReference && exit.status === "PENDING",
    )
  )
    throw new Error("Choisissez une demande de sortie encore en attente.");
  // The server currently rejects every VOTING replacement, including expired decisions.
  if (context.decisions.some((decision) => decision.status === "VOTING"))
    throw new Error("Une proposition de remplacement doit d’abord être clôturée.");
  const input = tontineInvitationInput(proposal.candidateHandle, new Date(proposal.expiresAt), now);
  if (
    context.detail.members.some(
      (member) => member.user.profile?.mansaIdentifier === input.recipientHandle,
    )
  )
    throw new Error("Le candidat appartient déjà au groupe.");
  return {
    exitReference: proposal.exitReference,
    candidateHandle: input.recipientHandle,
    expiresAt: input.expiresAt,
  };
}
export async function submitReplacementProposal(
  session: ClientSession,
  reference: string,
  handle: string | null,
  proposal: TontineReplacementProposal,
  fetcher?: typeof fetch,
) {
  const before = await loadTontineReplacement(session, reference, fetcher);
  const input = prepareReplacement(before, handle, proposal);
  const result = await proposeClientTontineReplacement(
    session,
    reference,
    input.exitReference,
    { candidateHandle: input.candidateHandle, expiresAt: input.expiresAt },
    fetcher,
  );
  const after = await loadTontineReplacement(session, reference, fetcher);
  const persisted = after.decisions.find(
    (decision) => decision.publicReference === result.publicReference,
  );
  const payload = persisted ? replacementPayload(persisted) : null;
  if (
    payload?.exitReference !== input.exitReference ||
    payload.candidateHandle !== input.candidateHandle
  )
    throw new Error("Proposition non confirmée. Actualisez sans la renouveler.");
  return after;
}
export async function submitReplacementVote(
  session: ClientSession,
  reference: string,
  handle: string | null,
  decisionReference: string,
  choice: "APPROVE" | "REJECT" | "ABSTAIN",
  fetcher?: typeof fetch,
) {
  const before = await loadTontineReplacement(session, reference, fetcher);
  const decision = before.decisions.find((record) => record.publicReference === decisionReference);
  if (!decision || !replacementCanVote(before, handle, decision))
    throw new Error("Ce vote n’est plus disponible. Actualisez.");
  await voteClientTontineDecision(session, reference, decisionReference, choice, fetcher);
  const after = await loadTontineReplacement(session, reference, fetcher);
  if (
    !after.decisions.some(
      (record) => record.publicReference === decisionReference && record.myVote === choice,
    )
  )
    throw new Error("Vote non confirmé. Actualisez sans le renouveler.");
  return after;
}
export function replacementExecutable(readiness: ClientTontineReplacementReadiness) {
  if (!validTontineReplacementReadiness(readiness)) return false;
  const r = readiness.requirements;
  return (
    readiness.executable &&
    readiness.decisionStatus === "APPROVED" &&
    r.collectiveApprovalRecorded &&
    r.collectiveApprovalCurrent &&
    r.exitRequestPending &&
    r.participationUnchanged &&
    r.candidateTermsAccepted &&
    r.candidateKycEligible &&
    r.financialSettlementConfirmed &&
    r.transferPolicyApproved &&
    r.positionEvidenceComplete &&
    !r.manualReviewRequired &&
    readiness.financialAssessment.contributionsLedgerVerified &&
    readiness.transferAssessment?.executable === true &&
    !readiness.transferAssessment.manualReviewRequired &&
    readiness.transferAssessment.reasons.length === 0 &&
    readiness.transferAssessment.contributionIds.length > 0 &&
    readiness.transferAssessment.rounds.length > 0
  );
}
export async function submitReplacementExecution(
  session: ClientSession,
  reference: string,
  handle: string | null,
  decisionReference: string,
  reviewed: ClientTontineReplacementReadiness,
  fetcher?: typeof fetch,
) {
  const before = await loadTontineReplacement(session, reference, fetcher);
  if (!replacementCreator(before, handle))
    throw new Error("Seul le créateur actif peut exécuter le remplacement.");
  const current = await getClientTontineReplacementReadiness(
    session,
    reference,
    decisionReference,
    fetcher,
  );
  if (!replacementExecutable(current) || JSON.stringify(current) !== JSON.stringify(reviewed))
    throw new Error("Les contrôles ont changé. Actualisez et vérifiez de nouveau.");
  const result = await executeClientTontineReplacement(
    session,
    reference,
    decisionReference,
    fetcher,
  );
  if (result.decisionReference !== decisionReference)
    throw new Error("Référence de remplacement incohérente.");
  if (!["EXECUTED", "REQUIRES_MANUAL_REVIEW"].includes(result.status))
    throw new Error("Résultat de remplacement incohérent. Actualisez.");
  const after = await loadTontineReplacement(session, reference, fetcher);
  if (
    result.status === "EXECUTED" &&
    !after.decisions.some(
      (decision) =>
        decision.publicReference === decisionReference && decision.status === "EXECUTED",
    )
  )
    throw new Error("Exécution persistante non confirmée. Actualisez sans la renouveler.");
  if (result.status === "REQUIRES_MANUAL_REVIEW") {
    if (!result.reviewReference) throw new Error("Référence de revue manquante.");
    const disputes = await listClientTontineDisputes(session, reference, fetcher);
    if (
      !disputes.some(
        (dispute) =>
          dispute.publicReference === result.reviewReference &&
          dispute.subjectReference === decisionReference,
      )
    )
      throw new Error("Dossier de revue non confirmé. Actualisez sans renouveler l’action.");
  }
  return { context: after, result };
}
