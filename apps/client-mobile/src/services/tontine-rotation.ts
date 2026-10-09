import type { ClientSession } from "../api/client-session";
import {
  getClientTontine,
  listClientTontineDecisions,
  listClientTontineParticipationShares,
  type ClientTontineDecisionRecord,
  type ClientTontineDetail,
  type ClientTontineParticipationShare,
} from "../api/tontines";

export function loadTontineRotation(
  session: ClientSession,
  reference: string,
  fetcher?: typeof fetch,
) {
  return Promise.all([
    getClientTontine(session, reference, fetcher),
    listClientTontineParticipationShares(session, reference, fetcher),
    listClientTontineDecisions(session, reference, fetcher),
  ]).then(([detail, shares, decisions]) => {
    if (detail.publicReference !== reference) throw new Error("Tontine reference mismatch");
    return {
      detail,
      shares,
      decisions: decisions.filter((decision) => decision.type === "INITIAL_SHARE_ROTATION"),
    };
  });
}
export type TontineRotationContext = Awaited<ReturnType<typeof loadTontineRotation>>;

export function validateTontineShareOrder(
  shares: ClientTontineParticipationShare[],
  order: string[],
): boolean {
  const configured = shares.filter((share) => share.status !== "CANCELLED");
  return (
    configured.length > 0 &&
    order.length === configured.length &&
    new Set(order).size === order.length &&
    configured.every((share) => share.status === "ACTIVE" && order.includes(share.publicReference))
  );
}

export function tontineDecisionShareOrder(
  decision: ClientTontineDecisionRecord,
  shares: ClientTontineParticipationShare[],
): string[] | null {
  const payload = decision.payload;
  if (typeof payload !== "object" || payload === null || !("shareReferences" in payload))
    return null;
  const references: unknown = payload.shareReferences;
  return Array.isArray(references) &&
    references.every((value): value is string => typeof value === "string") &&
    validateTontineShareOrder(shares, references)
    ? references
    : null;
}

export function tontineRotationVotingOpen(
  decision: ClientTontineDecisionRecord,
  now = Date.now(),
): boolean {
  return (
    decision.type === "INITIAL_SHARE_ROTATION" &&
    decision.status === "VOTING" &&
    Number.isFinite(Date.parse(decision.expiresAt)) &&
    Date.parse(decision.expiresAt) > now
  );
}

export function prepareTontineRotation(
  context: TontineRotationContext,
  order: string[],
  expiration: Date,
  now = Date.now(),
) {
  const { detail, shares, decisions } = context;
  if (
    !["DRAFT", "READY_TO_START"].includes(detail.status) ||
    !["MEMBER_VOTE_BEFORE_START", "ADMIN_PROPOSED_MEMBER_APPROVED"].includes(detail.rotationMethod)
  )
    throw new Error("Cette tontine n’autorise pas ce vote de rotation initiale.");
  if (!detail.members.some((member) => member.status === "ACTIVE"))
    throw new Error("Des membres actifs sont nécessaires.");
  if (!validateTontineShareOrder(shares, order))
    throw new Error(
      "Chaque part doit être active et figurer exactement une fois dans l’ordre proposé.",
    );
  if (decisions.some((decision) => tontineRotationVotingOpen(decision, now)))
    throw new Error("Une proposition est déjà ouverte.");
  if (!Number.isFinite(expiration.getTime()) || expiration.getTime() <= now)
    throw new Error("Choisissez une expiration future.");
  return { shareReferences: [...order], expiresAt: expiration.toISOString() };
}

export function moveTontineShare(order: string[], reference: string, direction: -1 | 1): string[] {
  const index = order.indexOf(reference);
  const destination = index + direction;
  if (index < 0 || destination < 0 || destination >= order.length) return order;
  const next = [...order];
  const other = next[destination];
  if (other === undefined) return order;
  next[index] = other;
  next[destination] = reference;
  return next;
}

export function tontineVoteProgress(
  decision: ClientTontineDecisionRecord,
): { approvals: number; received: number; required: number } | null {
  const quorum = decision.quorumRule;
  if (typeof quorum !== "object" || quorum === null || !("eligibleVoterUserIds" in quorum))
    return null;
  const raw: unknown = quorum.eligibleVoterUserIds;
  if (
    !Array.isArray(raw) ||
    !raw.every((value): value is string => typeof value === "string") ||
    raw.length === 0 ||
    new Set(raw).size !== raw.length
  )
    return null;
  const voters = new Map(
    decision.votes
      .filter((vote) => raw.includes(vote.voterUserId))
      .map((vote) => [vote.voterUserId, vote.choice]),
  );
  return {
    approvals: [...voters.values()].filter((choice) => choice === "APPROVE").length,
    received: voters.size,
    required: raw.length,
  };
}

export function tontineRotationStageAllowsVote(detail: ClientTontineDetail): boolean {
  return ["DRAFT", "READY_TO_START"].includes(detail.status);
}
