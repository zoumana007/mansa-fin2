import type { ClientSession } from "../api/client-session";
import {
  getClientTontine,
  getClientTontineRounds,
  listClientTontineDecisions,
  proposeClientTontineLifecycle,
  proposeClientTontineRoundDueDate,
  voteClientTontineDecision,
  type ClientTontineDetail,
  type ClientTontineRound,
  type ClientTontineDecisionRecord,
} from "../api/tontines";
import { tontineVoteProgress } from "./tontine-rotation";

export type TontineLifecycleAction = "PAUSE" | "RESUME" | "CANCEL";
export interface TontineGovernanceContext {
  detail: ClientTontineDetail;
  rounds: ClientTontineRound[];
  decisions: ClientTontineDecisionRecord[];
}
export type TontineGovernanceProposal =
  | { kind: "LIFECYCLE"; input: { action: TontineLifecycleAction; expiresAt: string } }
  | { kind: "DUE_DATE"; input: { roundNumber: number; newDueAt: string; expiresAt: string } };
const supported = new Set([
  "LIFECYCLE_PAUSE",
  "LIFECYCLE_RESUME",
  "LIFECYCLE_CANCEL",
  "ROUND_DUE_DATE_CHANGE",
]);
type Fetcher = typeof fetch;
export async function loadTontineGovernance(
  session: ClientSession,
  reference: string,
  fetcher?: Fetcher,
): Promise<TontineGovernanceContext> {
  const [detail, rounds, decisions] = await Promise.all([
    getClientTontine(session, reference, fetcher),
    getClientTontineRounds(session, reference, fetcher),
    listClientTontineDecisions(session, reference, fetcher),
  ]);
  if (detail.publicReference !== reference)
    throw new Error("La tontine reçue ne correspond pas à la demande.");
  return {
    detail,
    rounds,
    decisions: decisions.filter((decision) => supported.has(decision.type)),
  };
}
export function tontineGovernanceMembership(
  context: TontineGovernanceContext,
  handle: string | null,
) {
  return handle === null
    ? undefined
    : context.detail.members.find((member) => member.user.profile?.mansaIdentifier === handle);
}
export function tontineLifecycleActions(status: string): TontineLifecycleAction[] {
  return status === "ACTIVE"
    ? ["PAUSE", "CANCEL"]
    : status === "PAUSED"
      ? ["RESUME", "CANCEL"]
      : [];
}
export function tontineGovernanceOpen(decision: ClientTontineDecisionRecord, now = Date.now()) {
  return (
    supported.has(decision.type) &&
    decision.status === "VOTING" &&
    Number.isFinite(Date.parse(decision.expiresAt)) &&
    Date.parse(decision.expiresAt) > now
  );
}
export function tontineDueDateCandidates(context: TontineGovernanceContext, now = Date.now()) {
  return ["ACTIVE", "PAUSED"].includes(context.detail.status)
    ? context.rounds.filter(
        (round) =>
          round.dueDateChangeEligible === true &&
          Date.parse(round.opensAt) > now &&
          round.payoutStatus === "NOT_READY",
      )
    : [];
}
function validateDueDate(
  context: TontineGovernanceContext,
  roundNumber: number,
  date: Date,
  now: number,
) {
  const round = tontineDueDateCandidates(context, now).find(
    (item) => item.roundNumber === roundNumber,
  );
  if (round === undefined) throw new Error("Choisissez un tour futur sans cotisation engagée.");
  const previous = context.rounds.find((item) => item.roundNumber === roundNumber - 1);
  const next = context.rounds.find((item) => item.roundNumber === roundNumber + 1);
  const instant = date.getTime();
  if (
    !Number.isFinite(instant) ||
    instant <= now ||
    instant <= Date.parse(round.opensAt) ||
    (previous !== undefined &&
      (!Number.isFinite(Date.parse(previous.dueAt)) || instant <= Date.parse(previous.dueAt))) ||
    (next !== undefined &&
      (!Number.isFinite(Date.parse(next.dueAt)) || instant >= Date.parse(next.dueAt)))
  )
    throw new Error("L’échéance doit rester après l’ouverture et entre les tours voisins.");
  return round;
}
export function prepareTontineGovernance(
  context: TontineGovernanceContext,
  handle: string | null,
  proposal: TontineGovernanceProposal,
  now = Date.now(),
): TontineGovernanceProposal {
  const member = tontineGovernanceMembership(context, handle);
  if (member?.role !== "CREATOR" || member.status !== "ACTIVE")
    throw new Error("Seul le créateur actif peut proposer cette décision.");
  const expiration = Date.parse(proposal.input.expiresAt);
  if (!Number.isFinite(expiration) || expiration <= now)
    throw new Error("Choisissez une fin de vote future.");
  const type =
    proposal.kind === "LIFECYCLE" ? `LIFECYCLE_${proposal.input.action}` : "ROUND_DUE_DATE_CHANGE";
  if (
    context.decisions.some(
      (decision) => decision.type === type && tontineGovernanceOpen(decision, now),
    )
  )
    throw new Error("Une proposition équivalente attend déjà les votes.");
  if (proposal.kind === "LIFECYCLE") {
    if (!tontineLifecycleActions(context.detail.status).includes(proposal.input.action))
      throw new Error("Cette action n’est pas possible dans l’état actuel.");
  } else
    validateDueDate(context, proposal.input.roundNumber, new Date(proposal.input.newDueAt), now);
  return proposal.kind === "LIFECYCLE"
    ? { kind: proposal.kind, input: { ...proposal.input } }
    : { kind: proposal.kind, input: { ...proposal.input } };
}
export function tontineGovernanceCanVote(
  context: TontineGovernanceContext,
  handle: string | null,
  decision: ClientTontineDecisionRecord,
  now = Date.now(),
) {
  if (
    tontineGovernanceMembership(context, handle)?.status !== "ACTIVE" ||
    !tontineGovernanceOpen(decision, now) ||
    tontineVoteProgress(decision) === null
  )
    return false;
  if (decision.type === "ROUND_DUE_DATE_CHANGE") {
    const payload = decision.payload;
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("roundNumber" in payload) ||
      typeof payload.roundNumber !== "number" ||
      !("newDueAt" in payload) ||
      typeof payload.newDueAt !== "string" ||
      !("previousDueAt" in payload) ||
      typeof payload.previousDueAt !== "string"
    )
      return false;
    try {
      const round = validateDueDate(context, payload.roundNumber, new Date(payload.newDueAt), now);
      return Date.parse(round.dueAt) === Date.parse(payload.previousDueAt);
    } catch {
      return false;
    }
  }
  const payload = decision.payload;
  const expectedAction =
    decision.type === "LIFECYCLE_PAUSE"
      ? "PAUSE"
      : decision.type === "LIFECYCLE_RESUME"
        ? "RESUME"
        : "CANCEL";
  const target =
    expectedAction === "PAUSE"
      ? "PAUSED"
      : expectedAction === "RESUME"
        ? "ACTIVE"
        : "CANCEL_PENDING";
  return (
    typeof payload === "object" &&
    payload !== null &&
    "action" in payload &&
    payload.action === expectedAction &&
    "targetStatus" in payload &&
    payload.targetStatus === target &&
    tontineLifecycleActions(context.detail.status).includes(expectedAction)
  );
}
export async function submitTontineGovernance(
  session: ClientSession,
  reference: string,
  handle: string | null,
  proposal: TontineGovernanceProposal,
  fetcher?: Fetcher,
) {
  const current = await loadTontineGovernance(session, reference, fetcher);
  const checked = prepareTontineGovernance(current, handle, proposal);
  const result =
    checked.kind === "LIFECYCLE"
      ? await proposeClientTontineLifecycle(session, reference, checked.input, fetcher)
      : await proposeClientTontineRoundDueDate(session, reference, checked.input, fetcher);
  const updated = await loadTontineGovernance(session, reference, fetcher);
  const type =
    checked.kind === "LIFECYCLE" ? `LIFECYCLE_${checked.input.action}` : "ROUND_DUE_DATE_CHANGE";
  if (
    !updated.decisions.some(
      (decision) => decision.publicReference === result.publicReference && decision.type === type,
    )
  )
    throw new Error("La proposition n’est pas confirmée par le serveur.");
  return updated;
}
export async function submitTontineGovernanceVote(
  session: ClientSession,
  reference: string,
  handle: string | null,
  decisionReference: string,
  choice: "APPROVE" | "REJECT" | "ABSTAIN",
  fetcher?: Fetcher,
) {
  const current = await loadTontineGovernance(session, reference, fetcher);
  const decision = current.decisions.find((item) => item.publicReference === decisionReference);
  if (decision === undefined || !tontineGovernanceCanVote(current, handle, decision))
    throw new Error("Cette décision doit être actualisée avant de voter.");
  await voteClientTontineDecision(session, reference, decisionReference, choice, fetcher);
  const updated = await loadTontineGovernance(session, reference, fetcher);
  if (
    !updated.decisions.some(
      (item) => item.publicReference === decisionReference && item.myVote === choice,
    )
  )
    throw new Error("Votre vote n’est pas confirmé par le serveur.");
  return updated;
}
