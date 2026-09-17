import type { ClientCashReceipt } from "../api/cash-network";

export function buildCashReceiptShareMessage(receipt: ClientCashReceipt): string {
  const operation = receipt.operationType === "DEPOSIT" ? "Dépôt" : "Retrait";
  return [
    `Reçu Mansa Cash — ${operation}`,
    `Référence : ${receipt.reference}`,
    `Montant : ${receipt.amount} ${receipt.currencyCode}`,
    `Frais : ${receipt.feeAmount} ${receipt.currencyCode}`,
    `Total : ${receipt.total} ${receipt.currencyCode}`,
    `Statut : ${receipt.status}`,
    `Émis le : ${receipt.issuedAt}`,
    `Vérification : ${receipt.verificationPayload}`,
  ].join("\n");
}
