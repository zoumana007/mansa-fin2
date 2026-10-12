import type { ClientSession } from "./client-session";

export interface ClientTontineRefund {
  publicReference: string;
  refundReference: string;
  contributionReference: string;
  status: "PAID";
  amount: string;
  currencyCode: string;
  paidAt: string;
}
export interface ClientTontineRefundReceipt {
  publicReference: string;
  status: "ISSUED" | "AVAILABLE";
  countryCode: string;
  currencyCode: string;
  sourceSnapshotHash: string;
  sourceSnapshot: {
    version: 1;
    kind: "TONTINE_REFUND";
    settlementReference: string;
    refundReference: string;
    contributionReference: string;
    tontineReference: string;
    roundNumber: number;
    amountReceived: string;
    refundedFees: "0";
    refundedTaxes: "0";
    walletReference: string;
    paidAt: string;
  };
}
function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Reçu invalide.");
  return value as Record<string, unknown>;
}
function reference(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(value);
}
function date(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  );
}
export function parseClientTontineRefunds(value: unknown): ClientTontineRefund[] {
  if (!Array.isArray(value) || value.length > 100)
    throw new Error("Historique remboursement invalide.");
  const result = value.map((item: unknown) => {
    const row = record(item);
    if (
      !reference(row.publicReference) ||
      !/^tnrs_[A-Za-z0-9_-]{1,45}$/.test(row.publicReference) ||
      !reference(row.refundReference) ||
      !/^tnrf_[A-Za-z0-9_-]{1,45}$/.test(row.refundReference) ||
      !reference(row.contributionReference) ||
      row.status !== "PAID" ||
      typeof row.amount !== "string" ||
      !/^[1-9]\d{0,18}$/.test(row.amount) ||
      typeof row.currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(row.currencyCode) ||
      !date(row.paidAt)
    )
      throw new Error("Remboursement non confirmé.");
    return row as unknown as ClientTontineRefund;
  });
  if (new Set(result.map((row) => row.publicReference)).size !== result.length)
    throw new Error("Historique dupliqué.");
  return result;
}
export function parseClientTontineRefundReceipt(
  value: unknown,
  group: string,
  expected: ClientTontineRefund,
): ClientTontineRefundReceipt {
  const row = record(value),
    snapshot = record(row.sourceSnapshot);
  if (
    !reference(row.publicReference) ||
    !["ISSUED", "AVAILABLE"].includes(String(row.status)) ||
    row.currencyCode !== expected.currencyCode ||
    typeof row.countryCode !== "string" ||
    !/^[A-Z]{2}$/.test(row.countryCode) ||
    typeof row.sourceSnapshotHash !== "string" ||
    !/^[a-f0-9]{64}$/.test(row.sourceSnapshotHash) ||
    snapshot.version !== 1 ||
    snapshot.kind !== "TONTINE_REFUND" ||
    snapshot.settlementReference !== expected.publicReference ||
    snapshot.refundReference !== expected.refundReference ||
    snapshot.contributionReference !== expected.contributionReference ||
    snapshot.tontineReference !== group ||
    snapshot.amountReceived !== expected.amount ||
    snapshot.paidAt !== expected.paidAt ||
    snapshot.refundedFees !== "0" ||
    snapshot.refundedTaxes !== "0" ||
    !reference(snapshot.walletReference) ||
    typeof snapshot.roundNumber !== "number" ||
    !Number.isSafeInteger(snapshot.roundNumber) ||
    snapshot.roundNumber < 1
  )
    throw new Error("Le reçu ne correspond pas au remboursement crédité.");
  return row as unknown as ClientTontineRefundReceipt;
}
export function tontineRefundReceiptPdfUrl(session: ClientSession, group: string, refund: string) {
  if (!/^tnt_[A-Za-z0-9_-]{1,96}$/.test(group) || !/^tnrf_[A-Za-z0-9_-]{1,45}$/.test(refund))
    throw new Error("Référence invalide.");
  return `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(group)}/refund-instructions/${encodeURIComponent(refund)}/receipt/pdf`;
}
export function tontineRefundReceiptPdfFileName(refund: string) {
  if (!/^tnrf_[A-Za-z0-9_-]{1,45}$/.test(refund)) throw new Error("Référence invalide.");
  return `mansa-recu-remboursement-${refund}.pdf`;
}
