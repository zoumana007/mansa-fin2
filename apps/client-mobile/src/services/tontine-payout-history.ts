import type { ClientTontinePayout } from "../api/tontines";

const maximum = 9_223_372_036_854_775_807n;
function invalid(): never {
  throw new Error("Les informations du versement doivent être actualisées et vérifiées.");
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, positive = false): bigint {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,18})$/.test(value)) return invalid();
  const result = BigInt(value);
  if (result > maximum || (positive && result === 0n)) return invalid();
  return result;
}

/** Validate public evidence only: pricing, KYC and final authorization remain server-owned. */
export function assertTontinePayout(value: unknown): asserts value is ClientTontinePayout {
  if (
    !record(value) ||
    typeof value.publicReference !== "string" ||
    !value.publicReference ||
    typeof value.status !== "string" ||
    !value.status ||
    !Number.isSafeInteger(value.roundNumber) ||
    (value.roundNumber as number) < 1 ||
    typeof value.createdAt !== "string" ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    !record(value.amounts)
  )
    return invalid();
  const amounts = value.amounts;
  const gross = integer(amounts.gross, true),
    net = integer(amounts.net, true);
  if (
    gross !== net + integer(amounts.fee) + integer(amounts.tax) ||
    !Array.isArray(amounts.allocations) ||
    amounts.allocations.length === 0 ||
    amounts.allocations.length > 10_000
  )
    return invalid();
  const members = new Set<string>();
  let total = 0n,
    shares = 0;
  for (const allocation of amounts.allocations) {
    if (
      !record(allocation) ||
      typeof allocation.memberId !== "string" ||
      !allocation.memberId ||
      members.has(allocation.memberId) ||
      typeof allocation.allocationBps !== "number" ||
      !Number.isInteger(allocation.allocationBps) ||
      allocation.allocationBps < 1 ||
      allocation.allocationBps > 10_000
    )
      return invalid();
    members.add(allocation.memberId);
    shares += allocation.allocationBps;
    total += integer(allocation.amount, true);
  }
  if (shares !== 10_000 || total !== net) return invalid();
  if (
    value.status === "PAID" &&
    (typeof value.ledgerTransactionId !== "string" ||
      !value.ledgerTransactionId ||
      typeof value.paidAt !== "string" ||
      !Number.isFinite(Date.parse(value.paidAt)))
  )
    return invalid();
}

/** One current projection per round, independent of API sorting/timestamp ties.
 * The original preparation stays in server history; it cannot shadow a reduced payment.
 */
export function currentTontinePayouts(value: unknown): ClientTontinePayout[] {
  if (!Array.isArray(value)) return invalid();
  const byRound = new Map<number, ClientTontinePayout[]>();
  const references = new Set<string>();
  for (const item of value) {
    assertTontinePayout(item);
    if (references.has(item.publicReference)) return invalid();
    references.add(item.publicReference);
    const rows = byRound.get(item.roundNumber) ?? [];
    rows.push(item);
    byRound.set(item.roundNumber, rows);
  }
  return [...byRound.values()].map((rows) => {
    const paid = rows.filter((item) => item.status === "PAID");
    if (paid.length > 1 || (paid.length === 0 && rows.length !== 1)) return invalid();
    const selected = paid[0] ?? rows[0];
    if (selected === undefined) return invalid();
    return selected;
  });
}
