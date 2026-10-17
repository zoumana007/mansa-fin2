import type { ClientTontineReceipt, ClientTontinePayout } from "./tontines";

function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Preuve de versement invalide.");
  return value as Record<string, unknown>;
}
function minor(value: unknown): bigint {
  if (
    typeof value !== "string" ||
    !/^(0|[1-9]\d{0,18})$/.test(value) ||
    BigInt(value) > 9223372036854775807n
  )
    throw new Error("Montant de versement invalide.");
  return BigInt(value);
}
function checkPart(net: bigint, value: Record<string, unknown>, fraction: unknown) {
  const bps = value.allocationBps;
  if (
    typeof bps !== "number" ||
    !Number.isInteger(bps) ||
    bps < 1 ||
    bps > 10000 ||
    typeof fraction !== "number" ||
    !Number.isInteger(fraction) ||
    fraction < 0 ||
    fraction > 9999 ||
    minor(value.amount) * 10000n + BigInt(fraction) !== net * BigInt(bps) ||
    net <= 0n
  )
    throw new Error("Répartition exacte invalide.");
}
export function parseClientPayoutReceipt(
  value: unknown,
  group: string,
  round: number,
): ClientTontineReceipt {
  const row = record(value),
    snapshot = record(row.sourceSnapshot);
  if (
    snapshot.tontineReference !== group ||
    snapshot.roundNumber !== round ||
    typeof row.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(row.currencyCode)
  )
    throw new Error("Reçu de versement inattendu.");
  const net = minor(snapshot.netAmount);
  if (minor(snapshot.grossAmount) !== net + minor(snapshot.feeAmount) + minor(snapshot.taxAmount))
    throw new Error("Reçu déséquilibré.");
  minor(snapshot.amountReceived);
  if (snapshot.allocationPolicy === "EXACT_FRACTIONAL_V1")
    checkPart(
      net,
      { amount: snapshot.amountReceived, allocationBps: snapshot.allocationBps },
      snapshot.amountReceivedFractionalAtoms,
    );
  else if (
    snapshot.amountReceivedFractionalAtoms !== undefined ||
    (snapshot.allocationPolicy !== undefined &&
      snapshot.allocationPolicy !== "LARGEST_REMAINDER_V1")
  )
    throw new Error("Précision de reçu invalide.");
  return value as ClientTontineReceipt;
}
export function parseClientPayoutHistory(value: unknown): ClientTontinePayout[] {
  if (!Array.isArray(value) || value.length > 100)
    throw new Error("Historique de versements invalide.");
  for (const item of value) {
    const payout = record(item);
    if (payout.allocationPolicy !== undefined && payout.allocationPolicy !== "EXACT_FRACTIONAL_V1")
      throw new Error("Précision de versement inconnue.");
    const amounts = record(payout.amounts);
    const net = minor(amounts.net);
    if (
      !Array.isArray(amounts.allocations) ||
      amounts.allocations.length === 0 ||
      amounts.allocations.length > 10000
    )
      throw new Error("Répartition invalide.");
    const allocations = amounts.allocations.map(record);
    if (
      payout.allocationPolicy === "EXACT_FRACTIONAL_V1" ||
      allocations.some((part) => part.fractionalAtoms !== undefined)
    ) {
      for (const part of allocations) checkPart(net, part, part.fractionalAtoms);
      if (
        allocations.reduce((sum, part) => sum + Number(part.allocationBps), 0) !== 10000 ||
        new Set(allocations.map((part) => part.memberId)).size !== allocations.length
      )
        throw new Error("Parts exactes incohérentes.");
    }
  }
  return value as ClientTontinePayout[];
}
