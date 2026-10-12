import type { RoundReplanPayload } from "./tontine-round-replan-policy.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
export interface DeferredRoundSnapshot {
  version: 1;
  operation: "DEFER_ONLY";
  decisionReference: string;
  decisionSnapshotHash: string;
  evidenceHash: string;
  roundNumber: number;
  previousDueAt: string;
  newDueAt: string;
  previousGraceEndsAt: string | null;
  newGraceEndsAt: string | null;
  originalPayoutStatus: string;
  originalGross: string;
  remainingGross: string;
  refundedPrincipal: string;
  countryCode: string;
  currencyCode: string;
  environment: string;
  excludedUserIds: string[];
}
export function buildDeferredRoundSnapshot(
  payload: RoundReplanPayload,
  reference: string,
  source: { dueAt: Date; graceEndsAt: Date | null; payoutStatus: string },
  excludedUserIds: string[],
  now: Date,
): DeferredRoundSnapshot {
  const target = new Date(payload.newDueAt ?? "");
  const duration =
    source.graceEndsAt === null ? null : source.graceEndsAt.getTime() - source.dueAt.getTime();
  if (
    payload.mode !== "DEFER" ||
    !Number.isFinite(target.getTime()) ||
    target <= now ||
    target <= source.dueAt ||
    source.dueAt.toISOString() !== payload.previousDueAt ||
    !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(reference) ||
    excludedUserIds.length === 0 ||
    excludedUserIds.some((id) => !id) ||
    (duration !== null && (!Number.isSafeInteger(duration) || duration < 0))
  )
    throw new Error("Invalid deferred round application");
  const grace = duration === null ? null : new Date(target.getTime() + duration);
  if (grace !== null && !Number.isFinite(grace.getTime()))
    throw new Error("Invalid deferred grace period");
  return {
    version: 1,
    operation: "DEFER_ONLY",
    decisionReference: reference,
    decisionSnapshotHash: payload.snapshotHash,
    evidenceHash: payload.evidenceHash,
    roundNumber: payload.roundNumber,
    previousDueAt: payload.previousDueAt,
    newDueAt: target.toISOString(),
    previousGraceEndsAt: source.graceEndsAt?.toISOString() ?? null,
    newGraceEndsAt: grace?.toISOString() ?? null,
    originalPayoutStatus: source.payoutStatus,
    originalGross: payload.originalGross,
    remainingGross: payload.remainingGross,
    refundedPrincipal: payload.refundedPrincipal,
    countryCode: payload.countryCode,
    currencyCode: payload.currencyCode,
    environment: payload.environment,
    excludedUserIds: [...new Set(excludedUserIds)].sort(),
  };
}
export function parseDeferredRoundSnapshot(value: unknown, hash: string): DeferredRoundSnapshot {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    payoutSnapshotHash(value) !== hash
  )
    throw new Error("Deferred round proof is invalid");
  const row = value as DeferredRoundSnapshot;
  if (
    !("version" in value) ||
    value.version !== 1 ||
    !("operation" in value) ||
    value.operation !== "DEFER_ONLY" ||
    !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(row.decisionReference) ||
    !/^[a-f0-9]{64}$/.test(row.decisionSnapshotHash) ||
    !/^[a-f0-9]{64}$/.test(row.evidenceHash) ||
    !Number.isSafeInteger(row.roundNumber) ||
    row.roundNumber < 1 ||
    !/^[A-Z]{2}$/.test(row.countryCode) ||
    !/^[A-Z]{3}$/.test(row.currencyCode) ||
    typeof row.environment !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(row.environment) ||
    ![row.originalGross, row.remainingGross, row.refundedPrincipal].every(
      (amount) => typeof amount === "string" && /^[1-9]\d{0,18}$/.test(amount),
    ) ||
    BigInt(row.originalGross) !== BigInt(row.remainingGross) + BigInt(row.refundedPrincipal) ||
    ![row.previousDueAt, row.newDueAt].every(
      (date) => typeof date === "string" && Number.isFinite(Date.parse(date)),
    ) ||
    Date.parse(row.newDueAt) <= Date.parse(row.previousDueAt) ||
    !["NOT_READY", "READY", "PENDING_REVIEW", "APPROVED", "BLOCKED", "FAILED"].includes(
      row.originalPayoutStatus,
    ) ||
    !Array.isArray(row.excludedUserIds) ||
    row.excludedUserIds.length === 0 ||
    row.excludedUserIds.some((id) => typeof id !== "string" || !id) ||
    new Set(row.excludedUserIds).size !== row.excludedUserIds.length
  )
    throw new Error("Deferred round proof is inconsistent");
  if (
    row.previousGraceEndsAt === null
      ? row.newGraceEndsAt !== null
      : typeof row.previousGraceEndsAt !== "string" ||
        typeof row.newGraceEndsAt !== "string" ||
        !Number.isFinite(Date.parse(row.previousGraceEndsAt)) ||
        !Number.isFinite(Date.parse(row.newGraceEndsAt)) ||
        Date.parse(row.previousGraceEndsAt) < Date.parse(row.previousDueAt) ||
        Date.parse(row.newGraceEndsAt) - Date.parse(row.newDueAt) !==
          Date.parse(row.previousGraceEndsAt) - Date.parse(row.previousDueAt)
  )
    throw new Error("Deferred round grace period changed");
  return row;
}
