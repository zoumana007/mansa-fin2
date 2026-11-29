import { ConflictException } from "@nestjs/common";

export function assertConfirmedTransferTotal(
  expectedTotalDebit: string | undefined,
  amount: bigint,
  feesAndTaxes: bigint,
) {
  if (
    expectedTotalDebit !== undefined &&
    expectedTotalDebit !== (amount + feesAndTaxes).toString()
  ) {
    throw new ConflictException({
      code: "TRANSFER_QUOTE_CHANGED",
      message: "Le total du virement a changé. Consultez un nouveau devis avant de confirmer.",
    });
  }
}
