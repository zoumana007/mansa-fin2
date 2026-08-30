import type { MerchantPaymentReceipt } from "./merchant-activity";

export function merchantReceiptShareMessage(
  receipt: MerchantPaymentReceipt,
  merchantName: string,
): string {
  return [
    "Reçu MANSA Pro",
    `Commerce : ${safeText(merchantName)}`,
    `Montant : ${formatShareAmount(receipt.totalAmount, receipt.currencyCode)}`,
    `Statut : ${receipt.paymentStatus === "COMPLETED" ? "Confirmé" : safeText(receipt.paymentStatus)}`,
    `Client : ${safeText(receipt.payerMasked)}`,
    `Paiement : ${safeText(receipt.paymentReference)}`,
    `Reçu : ${safeText(receipt.reference)}`,
    `Support : ${safeText(receipt.supportReference)}`,
    `Émis le : ${new Date(receipt.issuedAt).toISOString()}`,
  ].join("\n");
}

function formatShareAmount(amount: string, currencyCode: string): string {
  const digits =
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: currencyCode,
    }).resolvedOptions().maximumFractionDigits ?? 2;
  const negative = amount.startsWith("-");
  const unsigned = negative ? amount.slice(1) : amount;
  if (!/^\d+$/.test(unsigned)) return `${safeText(amount)} ${safeText(currencyCode)}`;
  const padded = unsigned.padStart(digits + 1, "0");
  const major = digits === 0 ? padded : padded.slice(0, -digits);
  const fraction = digits === 0 ? "" : `,${padded.slice(-digits)}`;
  const grouped = new Intl.NumberFormat("fr-FR").format(BigInt(major));
  return `${negative ? "−" : ""}${grouped}${fraction} ${safeText(currencyCode)}`;
}

function safeText(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").trim();
}
