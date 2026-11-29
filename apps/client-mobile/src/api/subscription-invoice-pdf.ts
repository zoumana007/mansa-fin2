import type { ClientSession } from "./client-session";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

export function isValidInvoicePdfDownload(
  status: number,
  headers: Record<string, string>,
  prefixBase64: string,
): boolean {
  const contentType = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === "content-type",
  )?.[1];
  return (
    status === 200 &&
    contentType?.split(";")[0]?.trim().toLowerCase() === "application/pdf" &&
    prefixBase64 === "JVBERi0="
  ); // The five bytes "%PDF-".
}

/**
 * Builds the protected invoice endpoint. The bearer token is deliberately sent
 * in the request header by the native downloader, never embedded in a link.
 */
export function subscriptionInvoicePdfUrl(
  session: ClientSession,
  invoiceReference: string,
): string {
  if (invoiceReference.trim() === "" || /^\.{1,2}$/.test(invoiceReference))
    throw new Error("Référence de facture invalide.");
  return `${walletStatementApiBaseUrl(session)}/v1/subscriptions/invoices/${encodeURIComponent(invoiceReference)}/pdf`;
}

export function subscriptionInvoicePdfFileName(invoiceReference: string): string {
  const safeReference = invoiceReference.replace(/[^A-Za-z0-9_-]/g, "-").replace(/-+/g, "-");
  return `mansa-facture-${safeReference || "abonnement"}.pdf`;
}
