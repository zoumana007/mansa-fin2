import type { ClientPaymentReceipt } from "../api/payments";
import type { ClientTransferReceipt } from "../api/transfers";

export type ActivityReceipt =
  | { kind: "PAYMENT"; value: ClientPaymentReceipt }
  | { kind: "TRANSFER"; value: ClientTransferReceipt };

export function buildActivityReceiptShareMessage(receipt: ActivityReceipt): string {
  const value = receipt.value;
  const operationReference =
    receipt.kind === "PAYMENT" ? receipt.value.paymentReference : receipt.value.transferReference;
  return [
    "Reçu Mansa",
    `Référence du reçu : ${value.reference}`,
    `Référence de l’opération : ${operationReference}`,
    `Statut : ${value.status}`,
    `Total : ${value.totalAmount} ${value.currencyCode}`,
    `Vérification : ${value.verificationPayload}`,
  ].join("\n");
}
