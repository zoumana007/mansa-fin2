import type { ClientSession } from "../api/client-session";
import {
  subscriptionInvoicePdfFileName,
  subscriptionInvoicePdfUrl,
} from "../api/subscription-invoice-pdf";
import { downloadAndSharePrivatePdf } from "./private-pdf";

export function downloadAndShareSubscriptionInvoicePdf(
  session: ClientSession,
  invoiceReference: string,
  canShare?: () => boolean,
): Promise<string> {
  return downloadAndSharePrivatePdf(
    session,
    {
      url: subscriptionInvoicePdfUrl(session, invoiceReference),
      fileName: subscriptionInvoicePdfFileName(invoiceReference),
      dialogTitle: "Enregistrer ou partager la facture Mansa",
    },
    canShare,
  );
}
