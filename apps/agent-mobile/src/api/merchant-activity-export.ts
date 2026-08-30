import type { MerchantPaymentReceipt } from "./merchant-activity";

const columns = [
  "Date",
  "Référence paiement",
  "Référence reçu",
  "Moyen",
  "Statut",
  "Client masqué",
  "Montant mineur",
  "Frais mineurs",
  "Total mineur",
  "Devise",
] as const;

export function merchantReceiptsCsv(receipts: MerchantPaymentReceipt[]): string {
  const rows = receipts.map((receipt) => [
    receipt.issuedAt,
    receipt.paymentReference,
    receipt.reference,
    receipt.paymentType,
    receipt.paymentStatus,
    receipt.payerMasked,
    receipt.amount,
    receipt.feeAmount,
    receipt.totalAmount,
    receipt.currencyCode,
  ]);
  return [columns, ...rows].map((row) => row.map(csvCell).join(";")).join("\n");
}

function csvCell(value: string): string {
  const protectedValue = /^[\t\r\n +\-=@]/.test(value) ? `'${value}` : value;
  return `"${protectedValue.replaceAll('"', '""')}"`;
}
