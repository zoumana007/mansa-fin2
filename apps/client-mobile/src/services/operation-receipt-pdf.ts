import type { ClientSession } from "../api/client-session";
import { operationReceiptPdfRequest } from "../api/operation-receipt-pdf";
import { downloadAndSharePrivatePdf } from "./private-pdf";

export function downloadAndShareOperationReceiptPdf(
  session: ClientSession,
  kind: "PAYMENT" | "TRANSFER",
  receiptId: string,
  canShare?: () => boolean,
): Promise<string> {
  return downloadAndSharePrivatePdf(
    session,
    operationReceiptPdfRequest(session, kind, receiptId),
    canShare,
  );
}
