import type { ClientSession } from "./client-session";

export function tontineContributionReceiptPdfUrl(
  session: ClientSession,
  reference: string,
): string {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(reference))
    throw new Error("Référence de cotisation invalide.");
  return `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/contributions/${encodeURIComponent(reference)}/receipt/pdf`;
}
export function tontineContributionReceiptPdfFileName(reference: string): string {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(reference))
    throw new Error("Référence de cotisation invalide.");
  return `mansa-recu-cotisation-${reference}.pdf`;
}

export function tontineReceiptPdfUrl(
  session: ClientSession,
  reference: string,
  roundNumber: number,
): string {
  if (!Number.isSafeInteger(roundNumber) || roundNumber < 1)
    throw new Error("Numéro de tour invalide.");
  return `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(reference)}/rounds/${String(roundNumber)}/payout-receipt/pdf`;
}

export function tontineReceiptPdfFileName(reference: string, roundNumber: number): string {
  if (!Number.isSafeInteger(roundNumber) || roundNumber < 1)
    throw new Error("Numéro de tour invalide.");
  const safe = reference
    .replace(/[^A-Za-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
  return `mansa-recu-tontine-${safe || "tour"}-${String(roundNumber)}.pdf`;
}
