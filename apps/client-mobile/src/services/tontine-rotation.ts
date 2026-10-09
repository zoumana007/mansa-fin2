import type { ClientSession } from "../api/client-session";
import {
  getClientTontine,
  getClientTontineRounds,
  listClientTontineDecisions,
  listClientTontineParticipationShares,
  type ClientTontineDecisionRecord,
  type ClientTontineDetail,
  type ClientTontineParticipationShare,
  type ClientTontineRound,
} from "../api/tontines";

export type TontineRotationKind = "INITIAL_SHARE_ROTATION" | "SHARE_ROTATION_SWAP";
export interface TontineRotationContext {
  detail: ClientTontineDetail;
  shares: ClientTontineParticipationShare[];
  decisions: ClientTontineDecisionRecord[];
  rounds?: ClientTontineRound[];
}

export function loadTontineRotation(
  session: ClientSession,
  reference: string,
  fetcher?: typeof fetch,
  kind: TontineRotationKind = "INITIAL_SHARE_ROTATION",
): Promise<TontineRotationContext> {
  return Promise.all([
    getClientTontine(session, reference, fetcher),
    listClientTontineParticipationShares(session, reference, fetcher),
    listClientTontineDecisions(session, reference, fetcher),
    kind === "SHARE_ROTATION_SWAP"
      ? getClientTontineRounds(session, reference, fetcher)
      : Promise.resolve(undefined),
  ]).then(([detail, shares, decisions, rounds]) => {
    if (detail.publicReference !== reference) throw new Error("Tontine reference mismatch");
    return {
      detail,
      shares,
      decisions: decisions.filter((decision) => decision.type === kind),
      ...(rounds === undefined ? {} : { rounds }),
    };
  });
}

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
  if (decision.type === "SHARE_ROTATION_SWAP") {
    return Array.isArray(references) &&
      references.length === 2 &&
      references.every((value): value is string => typeof value === "string") &&
      new Set(references).size === 2 &&
      references.every((reference) =>
        shares.some((share) => share.publicReference === reference && share.status === "ACTIVE"),
      )
      ? references
      : null;
  }
  return Array.isArray(references) &&
    references.every((value): value is string => typeof value === "string") &&
    validateTontineShareOrder(shares, references)
    ? references
    : null;
}

export function tontineRotationVotingOpen(
  decision: ClientTontineDecisionRecord,
  now = Date.now(),
  kind: TontineRotationKind = "INITIAL_SHARE_ROTATION",
): boolean {
  return (
    decision.type === kind &&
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

export function tontineRotationStageAllowsVote(
  detail: ClientTontineDetail,
  kind: TontineRotationKind = "INITIAL_SHARE_ROTATION",
): boolean {
  return (
    kind === "SHARE_ROTATION_SWAP" ? ["ACTIVE", "PAUSED"] : ["DRAFT", "READY_TO_START"]
  ).includes(detail.status);
}

export function tontineSwapCandidates(
  context: TontineRotationContext,
  now = Date.now(),
): ClientTontineRound[] {
  return (context.rounds ?? []).filter(
    (round) =>
      round.swapEligible === true &&
      Date.parse(round.opensAt) > now &&
      round.payoutStatus === "NOT_READY" &&
      round.beneficiaryParticipationShare !== null &&
      context.shares.some(
        (share) =>
          share.publicReference === round.beneficiaryParticipationShare?.publicReference &&
          share.status === "ACTIVE",
      ),
  );
}

export function tontineSwapPartsEligible(
  context: TontineRotationContext,
  references: string[],
  now = Date.now(),
): boolean {
  if (references.length !== 2 || new Set(references).size !== 2) return false;
  const rounds = tontineSwapCandidates(context, now).filter((round) =>
    references.includes(round.beneficiaryParticipationShare?.publicReference ?? ""),
  );
  return (
    rounds.length === 2 &&
    references.every((reference) =>
      rounds.some((round) => round.beneficiaryParticipationShare?.publicReference === reference),
    )
  );
}

export function prepareTontineShareSwap(
  context: TontineRotationContext,
  references: string[],
  expiration: Date,
  now = Date.now(),
  reason?: string,
) {
  if (reason !== undefined && (reason.trim().length < 3 || reason.trim().length > 1000))
    throw new Error("Indiquez un motif de 3 à 1 000 caractères.");
  if (
    !tontineRotationStageAllowsVote(context.detail, "SHARE_ROTATION_SWAP") ||
    !context.detail.members.some((member) => member.status === "ACTIVE")
  )
    throw new Error("La permutation nécessite une tontine en cours et des membres actifs.");
  if (!tontineSwapPartsEligible(context, references, now))
    throw new Error("Choisissez deux parts distinctes dont les tours futurs sont encore intacts.");
  if (
    context.decisions.some((decision) =>
      tontineRotationVotingOpen(decision, now, "SHARE_ROTATION_SWAP"),
    )
  )
    throw new Error("Une permutation est déjà soumise au vote.");
  if (!Number.isFinite(expiration.getTime()) || expiration.getTime() <= now)
    throw new Error("Choisissez une expiration future.");
  return {
    shareReferences: [...references],
    expiresAt: expiration.toISOString(),
    ...(reason === undefined ? {} : { reason: reason.trim() }),
  };
}
