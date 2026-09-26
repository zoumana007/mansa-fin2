import type { ClientSession } from "./client-session";

/**
 * Builds the protected invoice endpoint. The bearer token is deliberately sent
 * in the request header by the native downloader, never embedded in a link.
 */
export function subscriptionInvoicePdfUrl(session: ClientSession, invoiceReference: string): string {
  return `${session.apiBaseUrl.replace(/\/$/, "")}/v1/subscriptions/invoices/${encodeURIComponent(invoiceReference)}/pdf`;
}

export function subscriptionInvoicePdfFileName(invoiceReference: string): string {
  const safeReference = invoiceReference.replace(/[^A-Za-z0-9_-]/g, "-").replace(/-+/g, "-");
  return `mansa-facture-${safeReference || "abonnement"}.pdf`;
}
