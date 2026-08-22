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

export type SupportEvidenceKind = "RECEIPT" | "PHOTO" | "DOCUMENT" | "SCREENSHOT";
export type SupportResolutionAction =
  | "SHOW_INFORMATION"
  | "OPEN_DISPUTE"
  | "ESCALATE_SUPPORT"
  | "REQUEST_REFUND_TRACE"
  | "REQUEST_TRANSFER_TRACE"
  | "REQUEST_AGENT_REVIEW"
  | "REQUEST_MERCHANT_BLOCK";

export interface TransactionHelpReason {
  code: TransactionHelpReasonCode;
  label: string;
  requiresEvidence?: boolean;
  evidenceKinds?: SupportEvidenceKind[];
  destructive?: boolean;
  resolutionAction?: SupportResolutionAction;
}

export interface GuidedSupportFlow {
  reasonCode: TransactionHelpReasonCode;
  evidenceKinds: SupportEvidenceKind[];
  resolutionAction: SupportResolutionAction;
  requiresServerAuthorization: boolean;
  createsAuditableCase: boolean;
}

const COMMON_REASONS: TransactionHelpReason[] = [
  {
    code: "UNRECOGNIZED_TRANSACTION",
    label: "Je ne reconnais pas cette transaction",
    destructive: true,
    resolutionAction: "OPEN_DISPUTE",
  },
  {
    code: "WRONG_AMOUNT",
    label: "Le montant débité est incorrect",
    requiresEvidence: true,
    evidenceKinds: ["RECEIPT", "PHOTO", "DOCUMENT"],
    resolutionAction: "OPEN_DISPUTE",
  },
  {
    code: "DUPLICATE_DEBIT",
    label: "J’ai été débité plusieurs fois",
    requiresEvidence: true,
    evidenceKinds: ["RECEIPT", "SCREENSHOT"],
    resolutionAction: "OPEN_DISPUTE",
  },
  { code: "WRONG_FEES", label: "Les frais ne semblent pas corrects", resolutionAction: "ESCALATE_SUPPORT" },
];

const REASONS_BY_KIND: Record<TransactionKind, TransactionHelpReason[]> = {
  CARD: [
    { code: "CARD_HELP", label: "Obtenir de l’aide avec ma carte", resolutionAction: "SHOW_INFORMATION" },
    {
      code: "REFUND_NOT_RECEIVED",
      label: "Le commerçant m’a remboursé, mais je n’ai rien reçu",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "DOCUMENT", "SCREENSHOT"],
      resolutionAction: "REQUEST_REFUND_TRACE",
    },
    ...COMMON_REASONS,
    {
      code: "BLOCK_MERCHANT",
      label: "Bloquer les futurs paiements à ce commerçant",
      destructive: true,
      resolutionAction: "REQUEST_MERCHANT_BLOCK",
    },
    {
      code: "GOODS_OR_SERVICES_ISSUE",
      label: "Problème avec un produit ou un service",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "PHOTO", "DOCUMENT"],
      resolutionAction: "OPEN_DISPUTE",
    },
    { code: "REWARDS_HELP", label: "Aide sur mes points ou récompenses", resolutionAction: "ESCALATE_SUPPORT" },
    { code: "WRONG_REWARDS", label: "Le nombre de points est incorrect", resolutionAction: "ESCALATE_SUPPORT" },
    { code: "AUTHORIZATION_DETAILS", label: "Voir les détails d’autorisation", resolutionAction: "SHOW_INFORMATION" },
  ],
  TPE: [
    { code: "CARD_HELP", label: "Obtenir de l’aide avec ma carte", resolutionAction: "SHOW_INFORMATION" },
    {
      code: "REFUND_NOT_RECEIVED",
      label: "Le commerçant m’a remboursé, mais je n’ai rien reçu",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "DOCUMENT", "SCREENSHOT"],
      resolutionAction: "REQUEST_REFUND_TRACE",
    },
    ...COMMON_REASONS,
    {
      code: "BLOCK_MERCHANT",
      label: "Bloquer les futurs paiements à ce commerçant",
      destructive: true,
      resolutionAction: "REQUEST_MERCHANT_BLOCK",
    },
    {
      code: "GOODS_OR_SERVICES_ISSUE",
      label: "Problème avec un produit ou un service",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "PHOTO", "DOCUMENT"],
      resolutionAction: "OPEN_DISPUTE",
    },
    { code: "AUTHORIZATION_DETAILS", label: "Voir les détails d’autorisation", resolutionAction: "SHOW_INFORMATION" },
  ],
  QR: [
    {
      code: "QR_WRONG_MERCHANT",
      label: "J’ai payé le mauvais commerçant",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "SCREENSHOT"],
      resolutionAction: "OPEN_DISPUTE",
    },
    ...COMMON_REASONS,
    {
      code: "GOODS_OR_SERVICES_ISSUE",
      label: "Problème avec un produit ou un service",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "PHOTO", "DOCUMENT"],
      resolutionAction: "OPEN_DISPUTE",
    },
  ],
  MOBILE_MONEY: [
    {
      code: "MOBILE_MONEY_NOT_CREDITED",
      label: "Le numéro Mobile Money n’a pas été crédité",
      resolutionAction: "REQUEST_TRANSFER_TRACE",
    },
    {
      code: "TRANSFER_PENDING_OR_FAILED",
      label: "Le transfert est en attente ou a échoué",
      resolutionAction: "REQUEST_TRANSFER_TRACE",
    },
    ...COMMON_REASONS,
  ],
  MANSA_TRANSFER: [
    {
      code: "TRANSFER_NOT_CREDITED",
      label: "Le destinataire n’a pas reçu l’argent",
      resolutionAction: "REQUEST_TRANSFER_TRACE",
    },
    {
      code: "TRANSFER_PENDING_OR_FAILED",
      label: "Le transfert est en attente ou a échoué",
      resolutionAction: "REQUEST_TRANSFER_TRACE",
    },
    ...COMMON_REASONS,
  ],
  BANK_TRANSFER: [
    {
      code: "TRANSFER_NOT_CREDITED",
      label: "Le bénéficiaire n’a pas reçu le virement",
      resolutionAction: "REQUEST_TRANSFER_TRACE",
    },
    {
      code: "TRANSFER_PENDING_OR_FAILED",
      label: "Le virement est en attente ou a échoué",
      resolutionAction: "REQUEST_TRANSFER_TRACE",
    },
    ...COMMON_REASONS,
  ],
  CASH_AGENT_IN: [
    {
      code: "AGENT_DISPUTE",
      label: "J’ai un problème avec l’agent",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "PHOTO", "DOCUMENT"],
      resolutionAction: "REQUEST_AGENT_REVIEW",
    },
    { code: "TRANSFER_NOT_CREDITED", label: "Mon solde n’a pas été crédité", resolutionAction: "REQUEST_TRANSFER_TRACE" },
    ...COMMON_REASONS,
  ],
  CASH_AGENT_OUT: [
    {
      code: "CASH_NOT_RECEIVED",
      label: "Je n’ai pas reçu les espèces",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "PHOTO", "DOCUMENT"],
      resolutionAction: "REQUEST_AGENT_REVIEW",
    },
    {
      code: "AGENT_DISPUTE",
      label: "J’ai un problème avec l’agent",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "PHOTO", "DOCUMENT"],
      resolutionAction: "REQUEST_AGENT_REVIEW",
    },
    ...COMMON_REASONS,
  ],
  REFUND: [
    {
      code: "REFUND_NOT_RECEIVED",
      label: "Le remboursement n’est pas arrivé",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "DOCUMENT", "SCREENSHOT"],
      resolutionAction: "REQUEST_REFUND_TRACE",
    },
    {
      code: "WRONG_AMOUNT",
      label: "Le montant remboursé est incorrect",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "DOCUMENT"],
      resolutionAction: "OPEN_DISPUTE",
    },
  ],
  RECURRING: [
    { code: "SUBSCRIPTION_ISSUE", label: "J’ai un problème avec cet abonnement", resolutionAction: "ESCALATE_SUPPORT" },
    {
      code: "BLOCK_MERCHANT",
      label: "Bloquer les futurs paiements à ce commerçant",
      destructive: true,
      resolutionAction: "REQUEST_MERCHANT_BLOCK",
    },
    ...COMMON_REASONS,
  ],
  PUBLIC_SECTOR: [
    {
      code: "PUBLIC_REFERENCE_ISSUE",
      label: "La référence administrative est incorrecte",
      requiresEvidence: true,
      evidenceKinds: ["RECEIPT", "DOCUMENT"],
      resolutionAction: "OPEN_DISPUTE",
    },
    {
      code: "TRANSFER_PENDING_OR_FAILED",
      label: "Le paiement est en attente ou a échoué",
      resolutionAction: "REQUEST_TRANSFER_TRACE",
    },
    ...COMMON_REASONS,
  ],
};

export function getTransactionHelpReasons(kind: TransactionKind): TransactionHelpReason[] {
  return [
    ...REASONS_BY_KIND[kind],
    { code: "OTHER", label: "Aide sur un autre sujet", resolutionAction: "ESCALATE_SUPPORT" },
  ];
}

export function getGuidedSupportFlow(reason: TransactionHelpReason): GuidedSupportFlow {
  return {
    reasonCode: reason.code,
    evidenceKinds: reason.evidenceKinds ?? [],
    resolutionAction: reason.resolutionAction ?? "ESCALATE_SUPPORT",
    requiresServerAuthorization:
      reason.destructive === true ||
      reason.resolutionAction === "OPEN_DISPUTE" ||
      reason.resolutionAction === "REQUEST_MERCHANT_BLOCK",
    createsAuditableCase: reason.resolutionAction !== "SHOW_INFORMATION",
  };
}

export function canRequestMerchantBlock(kind: TransactionKind): boolean {
  return kind === "CARD" || kind === "TPE" || kind === "RECURRING";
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
