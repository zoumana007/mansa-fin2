import type { MerchantPaymentReceipt } from "./merchant-activity";

export type MerchantActivityPeriod = "P7D" | "P30D" | "ALL";
export type MerchantActivitySort = "NEWEST" | "OLDEST" | "AMOUNT_DESC" | "AMOUNT_ASC";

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

export function sortMerchantReceipts(
  receipts: MerchantPaymentReceipt[],
  sort: MerchantActivitySort,
): MerchantPaymentReceipt[] {
  return [...receipts].sort((left, right) => {
    if (sort === "NEWEST" || sort === "OLDEST") {
      const comparison = new Date(left.issuedAt).getTime() - new Date(right.issuedAt).getTime();
      return sort === "NEWEST" ? -comparison : comparison;
    }
    const comparison =
      BigInt(left.amount) < BigInt(right.amount)
        ? -1
        : BigInt(left.amount) > BigInt(right.amount)
          ? 1
          : 0;
    return sort === "AMOUNT_DESC" ? -comparison : comparison;
  });
}
