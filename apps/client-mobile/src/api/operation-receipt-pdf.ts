import type { ClientSession } from "./client-session";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

export function operationReceiptPdfRequest(
  session: ClientSession,
  kind: string,
  receiptId: string,
) {
  if (
    (kind !== "PAYMENT" && kind !== "TRANSFER") ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(receiptId)
  )
    throw new Error("Référence du reçu invalide.");
  const payment = kind === "PAYMENT";
  return Object.freeze({
    url: `${walletStatementApiBaseUrl(session)}/v1/${payment ? "payments" : "transfers"}/me/receipts/${receiptId}/pdf`,
    fileName: `mansa-recu-${payment ? "paiement" : "transfert"}-${receiptId}.pdf`,
    dialogTitle: "Enregistrer ou partager la copie PDF du reçu",
  });
}
