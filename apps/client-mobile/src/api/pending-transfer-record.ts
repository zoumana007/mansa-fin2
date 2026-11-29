export interface PendingMansaTransfer {
  senderWalletId: string;
  recipientHandle: string;
  amount: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
  idempotencyKey: string;
  expectedTotalDebit?: string;
  message?: string;
  reviewedTransferId?: string;
}

export function parsePendingMansaTransfer(raw: string | null): PendingMansaTransfer | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const candidate = value as Record<string, unknown>;
    if (
      typeof candidate.senderWalletId !== "string" ||
      typeof candidate.recipientHandle !== "string" ||
      typeof candidate.amount !== "string" ||
      typeof candidate.currencyCode !== "string" ||
      typeof candidate.countryCode !== "string" ||
      typeof candidate.environment !== "string" ||
      typeof candidate.idempotencyKey !== "string" ||
      (candidate.expectedTotalDebit !== undefined &&
        (typeof candidate.expectedTotalDebit !== "string" ||
          !/^[1-9]\d{0,38}$/.test(candidate.expectedTotalDebit))) ||
      (candidate.message !== undefined && typeof candidate.message !== "string") ||
      (candidate.reviewedTransferId !== undefined &&
        typeof candidate.reviewedTransferId !== "string")
    )
      return null;
    return {
      senderWalletId: candidate.senderWalletId,
      recipientHandle: candidate.recipientHandle,
      amount: candidate.amount,
      currencyCode: candidate.currencyCode,
      countryCode: candidate.countryCode,
      environment: candidate.environment,
      idempotencyKey: candidate.idempotencyKey,
      ...(candidate.expectedTotalDebit === undefined
        ? {}
        : { expectedTotalDebit: candidate.expectedTotalDebit }),
      ...(candidate.message === undefined ? {} : { message: candidate.message }),
      ...(candidate.reviewedTransferId === undefined
        ? {}
        : { reviewedTransferId: candidate.reviewedTransferId }),
    };
  } catch {
    return null;
  }
}
