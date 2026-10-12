import type { ClientSession } from "../api/client-session";
import { tontineReceiptPdfFileName, tontineReceiptPdfUrl } from "../api/tontine-receipt-pdf";
import { downloadAndSharePrivatePdf } from "./private-pdf";
import {
  tontineRefundReceiptPdfUrl,
  tontineRefundReceiptPdfFileName,
} from "../api/tontine-refund-receipt";

export function downloadAndShareTontineRefundReceiptPdf(
  session: ClientSession,
  reference: string,
  refund: string,
): Promise<string> {
  return downloadAndSharePrivatePdf(session, {
    url: tontineRefundReceiptPdfUrl(session, reference, refund),
    fileName: tontineRefundReceiptPdfFileName(refund),
    dialogTitle: "Enregistrer ou partager le reçu de remboursement Tontine",
  });
}

export function downloadAndShareTontineReceiptPdf(
  session: ClientSession,
  reference: string,
  roundNumber: number,
): Promise<string> {
  return downloadAndSharePrivatePdf(session, {
    url: tontineReceiptPdfUrl(session, reference, roundNumber),
    fileName: tontineReceiptPdfFileName(reference, roundNumber),
    dialogTitle: "Enregistrer ou partager le reçu Tontine Mansa",
  });
}
