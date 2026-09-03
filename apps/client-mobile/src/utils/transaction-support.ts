import type { TransactionDetailModel, TransactionHelpReason } from "./transaction-experience";

export interface TransactionSupportDraft {
  categoryCode: string;
  subject: string;
  description: string;
  correlationId: string;
}

export function buildTransactionSupportDraft(
  detail: TransactionDetailModel,
  reason: TransactionHelpReason,
): TransactionSupportDraft {
  return {
    categoryCode: reason.code.toLowerCase(),
    subject: reason.label.slice(0, 150),
    description:
      `Référence du paiement : ${detail.reference}\nMotif : ${reason.code}\n${reason.description}`.slice(
        0,
        2000,
      ),
    correlationId: detail.reference,
  };
}
