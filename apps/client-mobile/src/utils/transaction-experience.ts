export type TransactionKind =
  | "CARD"
  | "TPE"
  | "QR"
  | "MOBILE_MONEY"
  | "MANSA_TRANSFER"
  | "BANK_TRANSFER"
  | "CASH_AGENT_IN"
  | "CASH_AGENT_OUT"
  | "REFUND"
  | "RECURRING"
  | "PUBLIC_SECTOR";

export type TransactionHelpReasonCode =
  | "CARD_HELP"
  | "UNRECOGNIZED_TRANSACTION"
  | "REFUND_NOT_RECEIVED"
  | "WRONG_AMOUNT"
  | "DUPLICATE_DEBIT"
  | "BLOCK_MERCHANT"
  | "GOODS_OR_SERVICES_ISSUE"
  | "REWARDS_HELP"
  | "WRONG_REWARDS"
  | "AUTHORIZATION_DETAILS"
  | "QR_WRONG_MERCHANT"
  | "MOBILE_MONEY_NOT_CREDITED"
  | "TRANSFER_NOT_CREDITED"
  | "TRANSFER_PENDING_OR_FAILED"
  | "CASH_NOT_RECEIVED"
  | "AGENT_DISPUTE"
  | "WRONG_FEES"
  | "SUBSCRIPTION_ISSUE"
  | "PUBLIC_REFERENCE_ISSUE"
  | "OTHER";

export interface TransactionHelpReason {
  code: TransactionHelpReasonCode;
  label: string;
  requiresEvidence?: boolean;
  destructive?: boolean;
}

const COMMON_REASONS: TransactionHelpReason[] = [
  { code: "UNRECOGNIZED_TRANSACTION", label: "Je ne reconnais pas cette transaction", destructive: true },
  { code: "WRONG_AMOUNT", label: "Le montant débité est incorrect", requiresEvidence: true },
  { code: "DUPLICATE_DEBIT", label: "J’ai été débité plusieurs fois", requiresEvidence: true },
  { code: "WRONG_FEES", label: "Les frais ne semblent pas corrects" },
];

const REASONS_BY_KIND: Record<TransactionKind, TransactionHelpReason[]> = {
  CARD: [
    { code: "CARD_HELP", label: "Obtenir de l’aide avec ma carte" },
    { code: "REFUND_NOT_RECEIVED", label: "Le commerçant m’a remboursé, mais je n’ai rien reçu", requiresEvidence: true },
    ...COMMON_REASONS,
    { code: "BLOCK_MERCHANT", label: "Bloquer les futurs paiements à ce commerçant", destructive: true },
    { code: "GOODS_OR_SERVICES_ISSUE", label: "Problème avec un produit ou un service", requiresEvidence: true },
    { code: "REWARDS_HELP", label: "Aide sur mes points ou récompenses" },
    { code: "WRONG_REWARDS", label: "Le nombre de points est incorrect" },
    { code: "AUTHORIZATION_DETAILS", label: "Voir les détails d’autorisation" },
  ],
  TPE: [
    { code: "CARD_HELP", label: "Obtenir de l’aide avec ma carte" },
    { code: "REFUND_NOT_RECEIVED", label: "Le commerçant m’a remboursé, mais je n’ai rien reçu", requiresEvidence: true },
    ...COMMON_REASONS,
    { code: "BLOCK_MERCHANT", label: "Bloquer les futurs paiements à ce commerçant", destructive: true },
    { code: "GOODS_OR_SERVICES_ISSUE", label: "Problème avec un produit ou un service", requiresEvidence: true },
    { code: "AUTHORIZATION_DETAILS", label: "Voir les détails d’autorisation" },
  ],
  QR: [
    { code: "QR_WRONG_MERCHANT", label: "J’ai payé le mauvais commerçant", requiresEvidence: true },
    ...COMMON_REASONS,
    { code: "GOODS_OR_SERVICES_ISSUE", label: "Problème avec un produit ou un service", requiresEvidence: true },
  ],
  MOBILE_MONEY: [
    { code: "MOBILE_MONEY_NOT_CREDITED", label: "Le numéro Mobile Money n’a pas été crédité" },
    { code: "TRANSFER_PENDING_OR_FAILED", label: "Le transfert est en attente ou a échoué" },
    ...COMMON_REASONS,
  ],
  MANSA_TRANSFER: [
    { code: "TRANSFER_NOT_CREDITED", label: "Le destinataire n’a pas reçu l’argent" },
    { code: "TRANSFER_PENDING_OR_FAILED", label: "Le transfert est en attente ou a échoué" },
    ...COMMON_REASONS,
  ],
  BANK_TRANSFER: [
    { code: "TRANSFER_NOT_CREDITED", label: "Le bénéficiaire n’a pas reçu le virement" },
    { code: "TRANSFER_PENDING_OR_FAILED", label: "Le virement est en attente ou a échoué" },
    ...COMMON_REASONS,
  ],
  CASH_AGENT_IN: [
    { code: "AGENT_DISPUTE", label: "J’ai un problème avec l’agent", requiresEvidence: true },
    { code: "TRANSFER_NOT_CREDITED", label: "Mon solde n’a pas été crédité" },
    ...COMMON_REASONS,
  ],
  CASH_AGENT_OUT: [
    { code: "CASH_NOT_RECEIVED", label: "Je n’ai pas reçu les espèces", requiresEvidence: true },
    { code: "AGENT_DISPUTE", label: "J’ai un problème avec l’agent", requiresEvidence: true },
    ...COMMON_REASONS,
  ],
  REFUND: [
    { code: "REFUND_NOT_RECEIVED", label: "Le remboursement n’est pas arrivé", requiresEvidence: true },
    { code: "WRONG_AMOUNT", label: "Le montant remboursé est incorrect", requiresEvidence: true },
  ],
  RECURRING: [
    { code: "SUBSCRIPTION_ISSUE", label: "J’ai un problème avec cet abonnement" },
    { code: "BLOCK_MERCHANT", label: "Bloquer les futurs paiements à ce commerçant", destructive: true },
    ...COMMON_REASONS,
  ],
  PUBLIC_SECTOR: [
    { code: "PUBLIC_REFERENCE_ISSUE", label: "La référence administrative est incorrecte", requiresEvidence: true },
    { code: "TRANSFER_PENDING_OR_FAILED", label: "Le paiement est en attente ou a échoué" },
    ...COMMON_REASONS,
  ],
};

export function getTransactionHelpReasons(kind: TransactionKind): TransactionHelpReason[] {
  return [...REASONS_BY_KIND[kind], { code: "OTHER", label: "Aide sur un autre sujet" }];
}

export function mapPaymentTypeToTransactionKind(type: string): TransactionKind {
  switch (type.toUpperCase()) {
    case "QR":
      return "QR";
    case "CARD":
      return "CARD";
    case "TPE":
      return "TPE";
    case "MOBILE_MONEY":
      return "MOBILE_MONEY";
    case "BANK_TRANSFER":
      return "BANK_TRANSFER";
    case "CASH_AGENT_IN":
      return "CASH_AGENT_IN";
    case "CASH_AGENT_OUT":
      return "CASH_AGENT_OUT";
    case "REFUND":
      return "REFUND";
    case "RECURRING":
      return "RECURRING";
    case "PUBLIC_SECTOR":
      return "PUBLIC_SECTOR";
    case "INTERNAL":
    case "MANSA_TRANSFER":
    default:
      return "MANSA_TRANSFER";
  }
}
