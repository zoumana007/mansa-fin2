import type { ClientTontineDecisionRecord } from "../api/tontines";
export function tontineRoundReplanPayload(
  decision: Pick<ClientTontineDecisionRecord, "type" | "status" | "payload">,
) {
  if (
    decision.type !== "REFUND_ROUND_REPLAN" ||
    !["VOTING", "APPROVED", "REJECTED", "EXPIRED", "EXECUTED"].includes(decision.status) ||
    decision.payload === null ||
    typeof decision.payload !== "object" ||
    Array.isArray(decision.payload)
  )
    return null;
  const row = decision.payload as Record<string, unknown>;
  if (
    row.version !== 1 ||
    typeof row.roundNumber !== "number" ||
    !Number.isSafeInteger(row.roundNumber) ||
    row.roundNumber < 1 ||
    typeof row.countryCode !== "string" ||
    !/^[A-Z]{2}$/.test(row.countryCode) ||
    typeof row.environment !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(row.environment) ||
    typeof row.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(row.currencyCode) ||
    typeof row.snapshotHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(row.snapshotHash) ||
    typeof row.evidenceHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(row.evidenceHash) ||
    typeof row.originalGross !== "string" ||
    !/^[1-9]\d{0,18}$/.test(row.originalGross) ||
    typeof row.remainingGross !== "string" ||
    !/^[1-9]\d{0,18}$/.test(row.remainingGross) ||
    typeof row.refundedPrincipal !== "string" ||
    !/^[1-9]\d{0,18}$/.test(row.refundedPrincipal) ||
    BigInt(row.originalGross) !== BigInt(row.remainingGross) + BigInt(row.refundedPrincipal) ||
    typeof row.reason !== "string" ||
    row.reason.trim().length < 3 ||
    row.reason.length > 500 ||
    typeof row.previousDueAt !== "string" ||
    !Number.isFinite(Date.parse(row.previousDueAt)) ||
    !["DEFER", "REDUCED_PAYOUT"].includes(String(row.mode)) ||
    (decision.status === "EXECUTED" && row.mode !== "DEFER") ||
    (row.mode === "REDUCED_PAYOUT" && row.newDueAt !== null) ||
    (row.mode === "DEFER" &&
      (typeof row.newDueAt !== "string" ||
        !Number.isFinite(Date.parse(row.newDueAt)) ||
        Date.parse(row.newDueAt) <= Date.parse(row.previousDueAt)))
  )
    return null;
  return {
    roundNumber: row.roundNumber,
    countryCode: row.countryCode,
    environment: row.environment,
    currencyCode: row.currencyCode,
    originalGross: row.originalGross,
    remainingGross: row.remainingGross,
    refundedPrincipal: row.refundedPrincipal,
    previousDueAt: row.previousDueAt,
    newDueAt: row.newDueAt as string | null,
    mode: row.mode as "DEFER" | "REDUCED_PAYOUT",
    reason: row.reason,
    snapshotHash: row.snapshotHash,
  };
}
