import type { ClientSession } from "../api/client-session";
import {
  tontineReceiptPdfFileName,
  tontineReceiptPdfUrl,
  tontineContributionReceiptPdfUrl,
  tontineContributionReceiptPdfFileName,
} from "../api/tontine-receipt-pdf";
import { downloadAndSharePrivatePdf } from "./private-pdf";
import {
  tontineRefundReceiptPdfUrl,
  tontineRefundReceiptPdfFileName,
} from "../api/tontine-refund-receipt";

export function downloadAndShareTontineContributionReceiptPdf(
  session: ClientSession,
  reference: string,
  canShare?: () => boolean,
): Promise<string> {
  return downloadAndSharePrivatePdf(
    session,
    {
      url: tontineContributionReceiptPdfUrl(session, reference),
      fileName: tontineContributionReceiptPdfFileName(reference),
      dialogTitle: "Enregistrer ou partager le reçu de cotisation Tontine",
    },
    canShare,
  );
}

export function downloadAndShareTontineRefundReceiptPdf(
  session: ClientSession,
  reference: string,
  refund: string,
  canShare?: () => boolean,
): Promise<string> {
  return downloadAndSharePrivatePdf(
    session,
    {
      url: tontineRefundReceiptPdfUrl(session, reference, refund),
      fileName: tontineRefundReceiptPdfFileName(refund),
      dialogTitle: "Enregistrer ou partager le reçu de remboursement Tontine",
    },
    canShare,
  );
}

export function downloadAndShareTontineReceiptPdf(
  session: ClientSession,
  reference: string,
  roundNumber: number,
  canShare?: () => boolean,
): Promise<string> {
  return downloadAndSharePrivatePdf(
    session,
    {
      url: tontineReceiptPdfUrl(session, reference, roundNumber),
      fileName: tontineReceiptPdfFileName(reference, roundNumber),
      dialogTitle: "Enregistrer ou partager le reçu Tontine Mansa",
    },
    canShare,
  );
}
