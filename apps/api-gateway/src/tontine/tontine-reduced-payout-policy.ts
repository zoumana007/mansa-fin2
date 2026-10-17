import type { Snapshot as PayoutSnapshot } from "./tontine-payout.service.js";
import { allocateTontineNet } from "./tontine-allocation.js";
import { requireExactTontineCredits } from "./tontine-exact-credit-guard.js";
import { MAX_TONTINE_LEDGER_AMOUNT, payoutSnapshotHash } from "./tontine-payout-policy.js";
import { parseRoundReplan, type RoundReplanPayload } from "./tontine-round-replan-policy.js";

export interface ReducedPayoutSnapshot {
  version: 1;
  operation: "REDUCED_PAYOUT_PREPARATION";
  decisionReference: string;
  plan: RoundReplanPayload;
  payout: PayoutSnapshot;
  originalPayout: { publicReference: string; snapshotHash: string; status: string } | null;
  excludedUserIds: string[];
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A separate revision: no original payout, contribution or round amount is rewritten. */
export function buildReducedPayoutSnapshot(
  decisionReference: string,
  plan: RoundReplanPayload,
  payout: PayoutSnapshot,
  originalPayout: ReducedPayoutSnapshot["originalPayout"],
  excludedUserIds: string[],
): ReducedPayoutSnapshot {
  const snapshot: ReducedPayoutSnapshot = {
    version: 1,
    operation: "REDUCED_PAYOUT_PREPARATION",
    decisionReference,
    plan: parseRoundReplan(plan),
    payout,
    originalPayout,
    excludedUserIds: [...new Set(excludedUserIds)].sort(),
  };
  return parseReducedPayoutSnapshot(snapshot, payoutSnapshotHash(snapshot));
}

export function parseReducedPayoutSnapshot(value: unknown, hash: string): ReducedPayoutSnapshot {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !/^[a-f0-9]{64}$/.test(hash) ||
    payoutSnapshotHash(value) !== hash
  )
    throw new Error("Reduced payout fingerprint is invalid");
  const snapshot = value as ReducedPayoutSnapshot;
  if (
    !("version" in value) ||
    value.version !== 1 ||
    !("operation" in value) ||
    value.operation !== "REDUCED_PAYOUT_PREPARATION" ||
    !/^tnd_[A-Za-z0-9_-]{1,45}$/.test(snapshot.decisionReference)
  )
    throw new Error("Reduced payout revision is invalid");
  const plan = parseRoundReplan(snapshot.plan);
  if (plan.mode !== "REDUCED_PAYOUT" || plan.newDueAt !== null)
    throw new Error("Reduced payout requires a reduced amount consent");
  const payout = snapshot.payout;
  const payoutValue: unknown = payout;
  if (
    !isRecord(payoutValue) ||
    (payoutValue.version !== 1 && payoutValue.version !== 2 && payoutValue.version !== 3) ||
    !/^[a-f0-9]{64}$/.test(payout.evidenceHash) ||
    typeof payout.pricingRuleId !== "string" ||
    !payout.pricingRuleId ||
    !Number.isSafeInteger(payout.pricingVersion) ||
    payout.pricingVersion < 1
  )
    throw new Error("Reduced payout pricing proof is invalid");
  const amounts = payout.amounts;
  if (
    !isRecord(amounts) ||
    ![amounts.gross, amounts.fee, amounts.tax, amounts.commission, amounts.net].every(
      (amount) =>
        typeof amount === "string" &&
        /^(0|[1-9]\d{0,18})$/.test(amount) &&
        BigInt(amount) <= MAX_TONTINE_LEDGER_AMOUNT,
    ) ||
    amounts.gross !== plan.remainingGross ||
    BigInt(amounts.net) <= 0n ||
    BigInt(amounts.gross) !== BigInt(amounts.net) + BigInt(amounts.fee) + BigInt(amounts.tax) ||
    BigInt(amounts.commission) > BigInt(amounts.fee) ||
    !Array.isArray(amounts.allocations) ||
    amounts.allocations.length === 0 ||
    amounts.allocations.length > 10_000
  )
    throw new Error("Reduced payout amounts are inconsistent");
  for (const item of amounts.allocations) {
    if (
      !isRecord(item) ||
      ![item.memberId, item.userId, item.walletId, item.accountId].every(
        (id) => typeof id === "string" && id.length > 0,
      ) ||
      !Number.isInteger(item.allocationBps) ||
      item.allocationBps <= 0 ||
      item.allocationBps > 10_000 ||
      typeof item.amount !== "string" ||
      !(payout.version === 3 ? /^(0|[1-9]\d{0,18})$/ : /^[1-9]\d{0,18}$/).test(item.amount)
    )
      throw new Error("Reduced payout shared allocation is inconsistent");
  }
  if (payout.version === 3) requireExactTontineCredits(amounts, 3);
  else {
    if (amounts.allocations.some((item) => (item.fractionalAtoms ?? 0) !== 0))
      throw new Error("Legacy fractional injection");
    const credits = allocateTontineNet(
      BigInt(amounts.net),
      amounts.allocations.map((item) => item.allocationBps),
      payout.version === 2,
    );
    if (amounts.allocations.some((item, index) => item.amount !== credits[index]))
      throw new Error("Reduced payout shared allocation is inconsistent");
  }
  for (const key of ["memberId", "userId", "accountId", "walletId"] as const)
    if (new Set(amounts.allocations.map((item) => item[key])).size !== amounts.allocations.length)
      throw new Error("Reduced payout beneficiaries are duplicated");
  if (amounts.allocations.reduce((sum, item) => sum + item.allocationBps, 0) !== 10_000)
    throw new Error("Reduced payout shares do not cover the net");
  const accounts = [
    BigInt(amounts.fee) > BigInt(amounts.commission) ? payout.feeAccountId : null,
    BigInt(amounts.commission) > 0n ? payout.commissionAccountId : null,
    BigInt(amounts.tax) > 0n ? payout.taxAccountId : null,
  ];
  if (
    accounts.some(
      (id) =>
        id !== null &&
        (typeof id !== "string" ||
          !id ||
          amounts.allocations.some((item) => item.accountId === id)),
    ) ||
    (BigInt(amounts.fee) > BigInt(amounts.commission) && !payout.feeAccountId) ||
    (BigInt(amounts.tax) > 0n && !payout.taxAccountId) ||
    (BigInt(amounts.commission) > 0n && !payout.commissionAccountId)
  )
    throw new Error("Reduced payout fee destinations are invalid");
  const original = snapshot.originalPayout;
  if (
    original !== null &&
    (typeof original !== "object" ||
      !/^tnpay_[A-Za-z0-9_-]{1,44}$/.test(original.publicReference) ||
      !/^[a-f0-9]{64}$/.test(original.snapshotHash) ||
      !["NOT_READY", "READY", "PENDING_REVIEW", "APPROVED", "BLOCKED", "FAILED"].includes(
        original.status,
      ))
  )
    throw new Error("Original payout proof is invalid");
  if (
    !Array.isArray(snapshot.excludedUserIds) ||
    snapshot.excludedUserIds.length === 0 ||
    snapshot.excludedUserIds.length > 10_001 ||
    snapshot.excludedUserIds.some((id) => typeof id !== "string" || !id) ||
    new Set(snapshot.excludedUserIds).size !== snapshot.excludedUserIds.length ||
    amounts.allocations.some((item) => !snapshot.excludedUserIds.includes(item.userId))
  )
    throw new Error("Reduced payout operator exclusions are invalid");
  return snapshot;
}
