import type { ClientSession } from "../api/client-session";
import { tontineReceiptPdfFileName, tontineReceiptPdfUrl } from "../api/tontine-receipt-pdf";
import { downloadAndSharePrivatePdf } from "./private-pdf";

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
