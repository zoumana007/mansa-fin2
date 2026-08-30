export type MerchantQrSummaryPeriod = "P7D" | "P30D" | "ALL";

const periodDays: Record<Exclude<MerchantQrSummaryPeriod, "ALL">, number> = {
  P7D: 7,
  P30D: 30,
};

export function merchantQrSummaryWindowStart(
  period: MerchantQrSummaryPeriod,
  now = new Date(),
): Date | null {
  if (period === "ALL") return null;
  return new Date(now.getTime() - periodDays[period] * 24 * 60 * 60 * 1000);
}
