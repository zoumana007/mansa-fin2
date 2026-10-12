import { MAX_TONTINE_LEDGER_AMOUNT, payoutSnapshotHash } from "./tontine-payout-policy.js";

export const ROUND_REPLAN_TYPE = "REFUND_ROUND_REPLAN";
export interface RoundReplanEvidence {
  version: 1;
  roundNumber: number;
  countryCode: string;
  environment: string;
  currencyCode: string;
  originalGross: string;
  remainingGross: string;
  refundedPrincipal: string;
  previousDueAt: string;
  evidenceHash: string;
}
export interface RoundReplanPayload extends RoundReplanEvidence {
  mode: "DEFER" | "REDUCED_PAYOUT";
  newDueAt: string | null;
  reason: string;
  snapshotHash: string;
}
/** Consent is not a payout authorization and does not rewrite any historical amount. */
export function buildRoundReplan(
  evidence: RoundReplanEvidence,
  input: { mode: "DEFER" | "REDUCED_PAYOUT"; newDueAt?: string; note: string },
  now: Date,
): RoundReplanPayload {
  if (
    !Number.isSafeInteger(evidence.roundNumber) ||
    evidence.roundNumber < 1 ||
    !/^[A-Z]{2}$/.test(evidence.countryCode) ||
    !/^[A-Z]{3}$/.test(evidence.currencyCode) ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(evidence.environment) ||
    !/^[a-f0-9]{64}$/.test(evidence.evidenceHash) ||
    ![evidence.originalGross, evidence.remainingGross, evidence.refundedPrincipal].every(
      (value) =>
        typeof value === "string" &&
        /^[1-9]\d{0,18}$/.test(value) &&
        BigInt(value) <= MAX_TONTINE_LEDGER_AMOUNT,
    ) ||
    BigInt(evidence.originalGross) !==
      BigInt(evidence.remainingGross) + BigInt(evidence.refundedPrincipal) ||
    !Number.isFinite(Date.parse(evidence.previousDueAt)) ||
    !["DEFER", "REDUCED_PAYOUT"].includes(input.mode) ||
    typeof input.note !== "string" ||
    input.note.trim().length < 3 ||
    input.note.length > 500
  )
    throw new Error("Invalid round reconciliation proposal");
  let newDueAt: string | null = null;
  if (input.mode === "DEFER") {
    const date = new Date(input.newDueAt ?? "");
    if (!Number.isFinite(date.getTime()) || date <= now || date <= new Date(evidence.previousDueAt))
      throw new Error("Deferred round date must be later than the original date and now");
    newDueAt = date.toISOString();
  } else if (input.newDueAt !== undefined)
    throw new Error("Reduced payout does not change the due date");
  const payload = { ...evidence, mode: input.mode, newDueAt, reason: input.note.trim() };
  return { ...payload, snapshotHash: payoutSnapshotHash(payload) };
}

export function parseRoundReplan(value: unknown): RoundReplanPayload {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid round reconciliation evidence");
  const payload = value as RoundReplanPayload;
  if (!("version" in value) || value.version !== 1)
    throw new Error("Invalid round reconciliation version");
  const { snapshotHash, ...unsigned } = payload;
  if (!/^[a-f0-9]{64}$/.test(snapshotHash) || payoutSnapshotHash(unsigned) !== snapshotHash)
    throw new Error("Round reconciliation evidence changed");
  // Validate shape without imposing today's date on an already persisted proposal.
  const checked = buildRoundReplan(
    {
      version: payload.version,
      roundNumber: payload.roundNumber,
      countryCode: payload.countryCode,
      environment: payload.environment,
      currencyCode: payload.currencyCode,
      originalGross: payload.originalGross,
      remainingGross: payload.remainingGross,
      refundedPrincipal: payload.refundedPrincipal,
      previousDueAt: payload.previousDueAt,
      evidenceHash: payload.evidenceHash,
    },
    {
      mode: payload.mode,
      note: payload.reason,
      ...(payload.newDueAt === null ? {} : { newDueAt: payload.newDueAt }),
    },
    new Date(0),
  );
  if (payoutSnapshotHash(checked) !== payoutSnapshotHash(payload))
    throw new Error("Non-canonical round reconciliation evidence");
  return checked;
}

export function assertRoundReplanElectorate(quorum: unknown, active: string[]) {
  if (quorum === null || typeof quorum !== "object" || Array.isArray(quorum))
    throw new Error("Invalid reconciliation electorate");
  const rule = quorum as {
    mode?: unknown;
    eligibleVoterUserIds?: unknown;
    requiredApprovals?: unknown;
  };
  const voters = rule.eligibleVoterUserIds;
  if (
    rule.mode !== "UNANIMOUS_ACTIVE_MEMBERS" ||
    !Array.isArray(voters) ||
    voters.length === 0 ||
    voters.length > 10_000 ||
    voters.some((value) => typeof value !== "string" || !value) ||
    new Set(voters).size !== voters.length ||
    rule.requiredApprovals !== voters.length ||
    active.length !== voters.length ||
    new Set(active).size !== active.length ||
    !active.every((value) => voters.includes(value))
  )
    throw new Error("Round reconciliation electorate changed");
  return voters as string[];
}
