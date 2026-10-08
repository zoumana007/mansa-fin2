import type { ClientSession } from "./client-session";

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
