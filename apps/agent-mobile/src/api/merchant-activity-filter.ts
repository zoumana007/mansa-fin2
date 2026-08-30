import type { MerchantPaymentReceipt } from "./merchant-activity";

export type MerchantActivityPeriod = "P7D" | "P30D" | "ALL";

const periodDays: Record<Exclude<MerchantActivityPeriod, "ALL">, number> = {
  P7D: 7,
  P30D: 30,
};

export function filterMerchantReceipts(
  receipts: MerchantPaymentReceipt[],
  search: string,
  period: MerchantActivityPeriod,
  now = new Date(),
): MerchantPaymentReceipt[] {
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const windowStart =
    period === "ALL" ? null : now.getTime() - periodDays[period] * 24 * 60 * 60 * 1000;

  return receipts.filter((receipt) => {
    if (windowStart !== null && new Date(receipt.issuedAt).getTime() < windowStart) return false;
    if (normalizedSearch.length === 0) return true;
    return [
      receipt.reference,
      receipt.paymentReference,
      receipt.payerMasked,
      receipt.amount,
      receipt.supportReference,
    ].some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
  });
}
