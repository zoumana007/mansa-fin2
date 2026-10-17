import { createHash } from "node:crypto";
import { allocateTontineNet } from "./tontine-allocation.js";
import { exactMinorAmount, exactMinorUnits } from "../ledger/exact-minor-amount.js";
import { encodeExactLedgerMagnitude } from "../ledger/exact-ledger-precision.js";

/** PostgreSQL BIGINT and Ledger use signed 64-bit amounts, not arbitrary JS bigint. */
export const MAX_TONTINE_LEDGER_AMOUNT = 9_223_372_036_854_775_807n;

export function payoutSnapshotHash(snapshot: unknown): string {
  const canonical = (value: unknown): string => {
    if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
    if (value !== null && typeof value === "object")
      return `{${Object.entries(value)
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
        .join(",")}}`;
    return JSON.stringify(value);
  };
  return createHash("sha256").update(canonical(snapshot)).digest("hex");
}

export function calculateExactTontineEntitlements(
  gross: bigint,
  rule: {
    fixedFeeAmount: bigint;
    variableFeeBps: number;
    minimumFeeAmount: bigint | null;
    maximumFeeAmount: bigint | null;
    taxBps: number;
    mansaCommissionBps: number;
    merchantCommissionBps: number;
    partnerCommissionBps: number;
  },
  recipients: {
    memberId: string;
    userId: string;
    walletId: string;
    accountId: string;
    allocationBps: number;
  }[],
) {
  const bps = [
    rule.variableFeeBps,
    rule.taxBps,
    rule.mansaCommissionBps,
    rule.merchantCommissionBps,
    rule.partnerCommissionBps,
  ];
  if (
    gross <= 0n ||
    gross > MAX_TONTINE_LEDGER_AMOUNT ||
    rule.fixedFeeAmount < 0n ||
    rule.fixedFeeAmount > MAX_TONTINE_LEDGER_AMOUNT ||
    bps.some((value) => !Number.isInteger(value) || value < 0 || value > 10_000) ||
    (rule.minimumFeeAmount !== null && rule.minimumFeeAmount < 0n) ||
    (rule.minimumFeeAmount !== null && rule.minimumFeeAmount > MAX_TONTINE_LEDGER_AMOUNT) ||
    (rule.maximumFeeAmount !== null && rule.maximumFeeAmount < 0n) ||
    (rule.maximumFeeAmount !== null && rule.maximumFeeAmount > MAX_TONTINE_LEDGER_AMOUNT) ||
    (rule.minimumFeeAmount !== null &&
      rule.maximumFeeAmount !== null &&
      rule.minimumFeeAmount > rule.maximumFeeAmount)
  )
    throw new Error("Invalid payout pricing");
  const commissionBps =
    rule.mansaCommissionBps + rule.merchantCommissionBps + rule.partnerCommissionBps;
  if (commissionBps > 10_000) throw new Error("Invalid payout commission");
  let fee = rule.fixedFeeAmount + (gross * BigInt(rule.variableFeeBps)) / 10_000n;
  if (rule.minimumFeeAmount !== null && fee < rule.minimumFeeAmount) fee = rule.minimumFeeAmount;
  if (rule.maximumFeeAmount !== null && fee > rule.maximumFeeAmount) fee = rule.maximumFeeAmount;
  const tax = (fee * BigInt(rule.taxBps)) / 10_000n;
  const commission = (fee * BigInt(commissionBps)) / 10_000n;
  const net = gross - fee - tax;
  if (net <= 0n) throw new Error("Payout fees consume the collected amount");
  if (
    recipients.length === 0 ||
    new Set(recipients.map((item) => item.memberId)).size !== recipients.length ||
    new Set(recipients.map((item) => item.userId)).size !== recipients.length ||
    new Set(recipients.map((item) => item.accountId)).size !== recipients.length ||
    recipients.some(
      (item) =>
        !Number.isInteger(item.allocationBps) ||
        item.allocationBps <= 0 ||
        item.allocationBps > 10_000,
    ) ||
    recipients.reduce((sum, item) => sum + item.allocationBps, 0) !== 10_000
  )
    throw new Error("Invalid payout recipients");
  const allocations = recipients.map((item) => ({
    ...item,
    entitlement: exactMinorAmount(net * BigInt(item.allocationBps), 10_000n),
  }));
  return {
    gross: gross.toString(),
    fee: fee.toString(),
    tax: tax.toString(),
    commission: commission.toString(),
    net: net.toString(),
    allocations,
  };
}

/** Current posting contract stays integer-only. rounded=true is retained for
 * historical fixtures/compatibility, never selected by new preparation services.
 */
export function calculateTontinePayout(
  gross: bigint,
  rule: Parameters<typeof calculateExactTontineEntitlements>[1],
  recipients: Parameters<typeof calculateExactTontineEntitlements>[2],
  rounded = false,
) {
  const exact = calculateExactTontineEntitlements(gross, rule, recipients);
  const credits = rounded
    ? allocateTontineNet(
        BigInt(exact.net),
        recipients.map((item) => item.allocationBps),
        true,
      )
    : exact.allocations.map((item) => exactMinorUnits(item.entitlement));
  const allocations = recipients.map((item, index) => {
    const amount = credits[index];
    if (amount === undefined) throw new Error("Missing payout credit");
    return { ...item, amount };
  });
  return {
    gross: exact.gross,
    fee: exact.fee,
    tax: exact.tax,
    commission: exact.commission,
    net: exact.net,
    allocations,
  };
}

export function calculatePrecisionTontinePayout(
  gross: bigint,
  rule: Parameters<typeof calculateExactTontineEntitlements>[1],
  recipients: Parameters<typeof calculateExactTontineEntitlements>[2],
) {
  const exact = calculateExactTontineEntitlements(gross, rule, recipients);
  return {
    ...exact,
    allocations: exact.allocations.map(({ entitlement, ...recipient }) => ({
      ...recipient,
      ...encodeExactLedgerMagnitude(entitlement),
    })),
  };
}
