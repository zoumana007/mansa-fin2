import type { TransactionDetailModel, TransactionHelpReason } from "./transaction-experience";
import type { WalletHistoryEntry } from "../api/wallet";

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

export function buildWalletHistorySupportDraft(
  entry: WalletHistoryEntry,
): TransactionSupportDraft | null {
  const reference =
    entry.operation?.reference ?? entry.reference ?? entry.transaction.businessReference;
  if (reference === null || reference.length === 0) return null;
  return {
    categoryCode: "transaction.assistance",
    subject: "Aide concernant une opération Mansa",
    description: [
      `Référence de l’opération : ${reference}`,
      `Type : ${entry.operation?.kind ?? entry.transaction.type}`,
      "Je souhaite obtenir de l’aide concernant cette opération.",
    ].join("\n"),
    correlationId: reference,
  };
}
