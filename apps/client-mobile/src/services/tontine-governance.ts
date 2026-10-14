import type { ClientSession } from "../api/client-session";
import {
  getClientTontine,
  getClientTontineRounds,
  listClientTontineDecisions,
  proposeClientTontineLifecycle,
  proposeClientTontineRoundDueDate,
  voteClientTontineDecision,
  voteClientTontineRefundConsent,
  voteClientTontineRoundReplan,
  previewClientTontineRefundConsent,
  proposeClientTontineRefundConsent,
  type ClientTontineDetail,
  type ClientTontineRound,
  type ClientTontineDecisionRecord,
} from "../api/tontines";
import { tontineVoteProgress } from "./tontine-rotation";
import { tontineRoundReplanPayload } from "./tontine-round-replan";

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
  "REFUND_FUND_RELEASE",
  "REFUND_ROUND_REPLAN",
]);
export function tontineRefundConsentPayload(
  decision: Pick<ClientTontineDecisionRecord, "type" | "status" | "payload">,
) {
  const value = decision.payload;
  if (
    decision.type !== "REFUND_FUND_RELEASE" ||
    !["VOTING", "APPROVED", "REJECTED", "EXPIRED"].includes(decision.status) ||
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  )
    return null;
  const payload = value as Record<string, unknown>;
  if (
    payload.version !== 1 ||
    typeof payload.refundReference !== "string" ||
    !/^tnrf_[a-f0-9]{32}$/.test(payload.refundReference) ||
    typeof payload.contributionReference !== "string" ||
    !/^[A-Za-z0-9_.-]{3,50}$/.test(payload.contributionReference) ||
    typeof payload.snapshotHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(payload.snapshotHash) ||
    typeof payload.amount !== "string" ||
    !/^[1-9]\d{0,18}$/.test(payload.amount) ||
    typeof payload.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(payload.currencyCode) ||
    typeof payload.countryCode !== "string" ||
    !/^[A-Z]{2}$/.test(payload.countryCode) ||
    typeof payload.environment !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(payload.environment) ||
    typeof payload.sourceRoundNumber !== "number" ||
    !Number.isSafeInteger(payload.sourceRoundNumber) ||
    payload.sourceRoundNumber < 1 ||
    typeof payload.reason !== "string" ||
    payload.reason.trim().length < 3 ||
    payload.reason.length > 500
  )
    return null;
  return {
    refundReference: payload.refundReference,
    contributionReference: payload.contributionReference,
    snapshotHash: payload.snapshotHash,
    amount: payload.amount,
    currencyCode: payload.currencyCode,
    countryCode: payload.countryCode,
    environment: payload.environment,
    sourceRoundNumber: payload.sourceRoundNumber,
    reason: payload.reason,
  };
}
export async function previewTontineRefundConsent(
  session: ClientSession,
  reference: string,
  refundReference: string,
  fetcher?: Fetcher,
) {
  if (!/^tnrf_[a-f0-9]{32}$/.test(refundReference))
    throw new Error("Référence d’instruction invalide.");
  const response = await previewClientTontineRefundConsent(
    session,
    reference,
    refundReference,
    fetcher,
  );
  if (
    typeof response !== "object" ||
    response === null ||
    !("payload" in response) ||
    !("executionAvailable" in response) ||
    response.executionAvailable !== false ||
    !("fundsReleased" in response) ||
    response.fundsReleased !== false
  )
    throw new Error("Prévisualisation non vérifiable.");
  const payload = tontineRefundConsentPayload({
    type: "REFUND_FUND_RELEASE",
    status: "VOTING",
    payload: response.payload,
  });
  if (payload?.refundReference !== refundReference)
    throw new Error("Preuves du remboursement invalides.");
  return payload;
}
export async function proposeTontineRefundConsent(
  session: ClientSession,
  reference: string,
  preview: NonNullable<ReturnType<typeof tontineRefundConsentPayload>>,
  expiresAt: string,
  fetcher?: Fetcher,
) {
  if (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())
    throw new Error("Choisissez une fin de vote future.");
  const fresh = await previewTontineRefundConsent(
    session,
    reference,
    preview.refundReference,
    fetcher,
  );
  if (JSON.stringify(fresh) !== JSON.stringify(preview))
    throw new Error("Le dossier a changé. Vérifiez-le à nouveau.");
  const response = await proposeClientTontineRefundConsent(
    session,
    reference,
    preview.refundReference,
    { countryCode: preview.countryCode, environment: preview.environment, expiresAt },
    fetcher,
  );
  if (
    typeof response !== "object" ||
    response === null ||
    !("publicReference" in response) ||
    typeof response.publicReference !== "string" ||
    !("executionAvailable" in response) ||
    response.executionAvailable !== false ||
    !("fundsReleased" in response) ||
    response.fundsReleased !== false
  )
    throw new Error("La proposition doit être vérifiée auprès du serveur.");
  const context = await loadTontineGovernance(session, reference, fetcher);
  const persisted = context.decisions.find(
    (decision) => decision.publicReference === response.publicReference,
  );
  if (
    persisted?.type !== "REFUND_FUND_RELEASE" ||
    persisted.status !== "VOTING" ||
    persisted.expiresAt !== expiresAt ||
    JSON.stringify(tontineRefundConsentPayload(persisted)) !== JSON.stringify(preview)
  )
    throw new Error(
      "La proposition n’est pas confirmée par le serveur. Actualisez sans répéter l’envoi.",
    );
  return context;
}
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
  if (decision.type === "REFUND_FUND_RELEASE") {
    const payload = tontineRefundConsentPayload(decision);
    return (
      payload !== null &&
      payload.countryCode === context.detail.countryCode &&
      payload.currencyCode === context.detail.currencyCode
    );
  }
  if (decision.type === "REFUND_ROUND_REPLAN") {
    const replan = tontineRoundReplanPayload(decision);
    return (
      replan !== null &&
      replan.countryCode === context.detail.countryCode &&
      replan.currencyCode === context.detail.currencyCode
    );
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
  expectedRefundSnapshotHash?: string,
) {
  const current = await loadTontineGovernance(session, reference, fetcher);
  const decision = current.decisions.find((item) => item.publicReference === decisionReference);
  if (decision === undefined || !tontineGovernanceCanVote(current, handle, decision))
    throw new Error("Cette décision doit être actualisée avant de voter.");
  const refund = tontineRefundConsentPayload(decision);
  const replan = tontineRoundReplanPayload(decision);
  if (decision.type === "REFUND_ROUND_REPLAN") {
    if (replan === null || expectedRefundSnapshotHash !== replan.snapshotHash)
      throw new Error("Le plan a changé depuis votre confirmation. Actualisez avant de voter.");
    await voteClientTontineRoundReplan(
      session,
      reference,
      decisionReference,
      {
        countryCode: replan.countryCode,
        environment: replan.environment,
        choice,
        expectedSnapshotHash: replan.snapshotHash,
      },
      fetcher,
    );
  } else if (decision.type === "REFUND_FUND_RELEASE") {
    if (refund === null) throw new Error("Les preuves du consentement sont invalides.");
    if (expectedRefundSnapshotHash !== refund.snapshotHash)
      throw new Error(
        "Le remboursement a changé depuis votre confirmation. Actualisez avant de voter.",
      );
    await voteClientTontineRefundConsent(
      session,
      reference,
      decisionReference,
      { countryCode: refund.countryCode, environment: refund.environment, choice },
      fetcher,
    );
  } else await voteClientTontineDecision(session, reference, decisionReference, choice, fetcher);
  const updated = await loadTontineGovernance(session, reference, fetcher);
  if (
    !updated.decisions.some(
      (item) =>
        item.publicReference === decisionReference &&
        item.myVote === choice &&
        (replan === null ||
          (JSON.stringify(tontineRoundReplanPayload(item)) === JSON.stringify(replan) &&
            ["VOTING", "APPROVED", "REJECTED", "EXECUTED"].includes(item.status))) &&
        (refund === null ||
          JSON.stringify(tontineRefundConsentPayload(item)) === JSON.stringify(refund)) &&
        (refund === null || ["VOTING", "APPROVED", "REJECTED"].includes(item.status)),
    )
  )
    throw new Error("Votre vote n’est pas confirmé par le serveur.");
  return updated;
}
