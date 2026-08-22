import type { ClientPayment, ClientPaymentReceipt } from "../api/payments";

export type TransactionKind =
  | "CARD"
  | "TPE"
  | "QR"
  | "MOBILE_MONEY"
  | "MANSA_TRANSFER"
  | "CASH_IN"
  | "CASH_OUT"
  | "BANK_TRANSFER"
  | "GOVERNMENT"
  | "REFUND"
  | "RECURRING"
  | "UNKNOWN";

export type EvidenceKind = "RECEIPT" | "PHOTO" | "DOCUMENT";

export type SupportResolutionAction =
  | "SHOW_INFORMATION"
  | "OPEN_DISPUTE"
  | "ESCALATE_SUPPORT"
  | "REQUEST_REFUND_TRACE"
  | "REQUEST_TRANSFER_TRACE"
  | "REQUEST_AGENT_REVIEW"
  | "REQUEST_MERCHANT_BLOCK";

export interface TransactionHelpReason {
  code: string;
  label: string;
  description: string;
  evidence: EvidenceKind[];
  severity: "INFO" | "SUPPORT" | "DISPUTE" | "FRAUD";
  canBlockMerchant: boolean;
}

export interface GuidedSupportFlow {
  reasonCode: string;
  evidenceKinds: EvidenceKind[];
  resolutionAction: SupportResolutionAction;
  requiresServerAuthorization: boolean;
  createsAuditableCase: boolean;
}

export interface TransactionDetailModel {
  kind: TransactionKind;
  title: string;
  amount: string;
  currencyCode: string;
  status: string;
  date: string;
  reference: string;
  feeAmount: string;
  merchantName: string | null;
  merchantReference: string | null;
  paymentMethod: string;
  supportReference: string | null;
  receiptId: string | null;
  receiptReference: string | null;
  countryCode: string | null;
  payerMasked: string | null;
  lifecycle: { label: string; at: string }[];
  flags: string[];
}

function contains(value: string, candidates: string[]) {
  const normalized = value.toLowerCase();
  return candidates.some((candidate) => normalized.includes(candidate));
}

export function inferTransactionKind(payment: ClientPayment): TransactionKind {
  const text = `${payment.type} ${payment.description}`;
  if (contains(text, ["refund", "rembours"])) return "REFUND";
  if (contains(text, ["subscription", "abonnement", "recurring", "récurrent"])) return "RECURRING";
  if (contains(text, ["mobile money", "orange money", "wave", "moov money"])) return "MOBILE_MONEY";
  if (contains(text, ["cash out", "retrait agent", "withdrawal"])) return "CASH_OUT";
  if (contains(text, ["cash in", "dépôt agent", "deposit agent"])) return "CASH_IN";
  if (
    contains(text, ["gouvernement", "administration", "impôt", "taxe", "amende", "public sector"])
  )
    return "GOVERNMENT";
  if (contains(text, ["bank transfer", "virement bancaire", "iban"])) return "BANK_TRANSFER";
  if (payment.type === "QR") return "QR";
  if (contains(text, ["tpe", "terminal", "pos"])) return "TPE";
  if (contains(text, ["mansa", "transfert"])) return "MANSA_TRANSFER";
  if (contains(text, ["card", "carte"])) return "CARD";
  return "UNKNOWN";
}

export function buildTransactionDetail(
  payment: ClientPayment,
  receipt?: ClientPaymentReceipt,
): TransactionDetailModel {
  const kind = inferTransactionKind(payment);
  const completedAt = payment.completedAt ?? undefined;
  const lifecycle = [
    { label: "Créé", at: payment.createdAt },
    ...(completedAt === undefined ? [] : [{ label: "Terminé", at: completedAt }]),
  ];
  const flags: string[] = [];
  if (contains(payment.status, ["failed", "rejected", "échec"])) flags.push("PAIEMENT_EN_ECHEC");
  if (contains(payment.description, ["duplicate", "doublon"])) flags.push("DOUBLON_POSSIBLE");
  if (kind === "RECURRING") flags.push("PAIEMENT_RECURRENCE_DETECTEE");

  return {
    kind,
    title: receipt?.merchant.tradeName ?? payment.description,
    amount: payment.amount,
    currencyCode: payment.currencyCode,
    status: payment.status,
    date: payment.completedAt ?? payment.createdAt,
    reference: payment.publicReference,
    feeAmount: payment.feeAmount,
    merchantName: receipt?.merchant.tradeName ?? null,
    merchantReference: receipt?.merchant.reference ?? null,
    paymentMethod: kindLabel(kind),
    supportReference: receipt?.supportReference ?? null,
    receiptId: receipt?.id ?? null,
    receiptReference: receipt?.reference ?? null,
    countryCode: receipt?.countryCode ?? null,
    payerMasked: receipt?.payerMasked ?? null,
    lifecycle,
    flags,
  };
}

export function kindLabel(kind: TransactionKind): string {
  switch (kind) {
    case "CARD":
      return "Carte";
    case "TPE":
      return "TPE";
    case "QR":
      return "QR marchand";
    case "MOBILE_MONEY":
      return "Mobile Money";
    case "MANSA_TRANSFER":
      return "Transfert MANSA";
    case "CASH_IN":
      return "Dépôt Cash Agent";
    case "CASH_OUT":
      return "Retrait Cash Agent";
    case "BANK_TRANSFER":
      return "Virement bancaire";
    case "GOVERNMENT":
      return "Paiement administration";
    case "REFUND":
      return "Remboursement";
    case "RECURRING":
      return "Paiement récurrent";
    default:
      return "Paiement";
  }
}

const commonReasons: TransactionHelpReason[] = [
  {
    code: "UNAUTHORIZED_TRANSACTION",
    label: "Je ne reconnais pas ce paiement",
    description: "Signaler une opération potentiellement frauduleuse ou non autorisée.",
    evidence: [],
    severity: "FRAUD",
    canBlockMerchant: false,
  },
  {
    code: "DUPLICATE_DEBIT",
    label: "J’ai été débité deux fois",
    description: "Vérifier et contester un doublon de débit.",
    evidence: ["RECEIPT"],
    severity: "DISPUTE",
    canBlockMerchant: false,
  },
  {
    code: "WRONG_FEES",
    label: "Les frais semblent incorrects",
    description: "Demander la vérification du calcul des frais.",
    evidence: ["RECEIPT"],
    severity: "SUPPORT",
    canBlockMerchant: false,
  },
];

function merchantReasons(): TransactionHelpReason[] {
  return [
    {
      code: "REFUND_MISSING",
      label: "Remboursement promis non reçu",
      description: "Le commerçant a annoncé un remboursement qui n’est pas arrivé.",
      evidence: ["RECEIPT", "PHOTO"],
      severity: "DISPUTE",
      canBlockMerchant: false,
    },
    {
      code: "WRONG_AMOUNT",
      label: "Montant débité incorrect",
      description: "Le montant payé ne correspond pas au montant attendu.",
      evidence: ["RECEIPT", "PHOTO"],
      severity: "DISPUTE",
      canBlockMerchant: false,
    },
    {
      code: "GOODS_SERVICES_PROBLEM",
      label: "Problème avec un bien ou un service",
      description: "Produit ou service non livré, non conforme ou annulé.",
      evidence: ["RECEIPT", "PHOTO", "DOCUMENT"],
      severity: "DISPUTE",
      canBlockMerchant: false,
    },
    {
      code: "BLOCK_FUTURE_MERCHANT_PAYMENTS",
      label: "Bloquer les futurs paiements à ce commerçant",
      description:
        "Disponible uniquement si le rail de paiement permet un blocage sûr côté serveur.",
      evidence: [],
      severity: "SUPPORT",
      canBlockMerchant: true,
    },
  ];
}

export function getHelpReasons(kind: TransactionKind): TransactionHelpReason[] {
  const other: TransactionHelpReason = {
    code: "OTHER",
    label: "Aide sur un autre sujet",
    description: "Accéder à l’assistance générale en conservant la référence de cette transaction.",
    evidence: [],
    severity: "INFO",
    canBlockMerchant: false,
  };

  switch (kind) {
    case "CARD":
    case "TPE":
      return [
        ...commonReasons,
        ...merchantReasons(),
        {
          code: "CARD_HELP",
          label: "Aide avec ma carte",
          description: "Carte, autorisation, paiement refusé ou détails d’autorisation.",
          evidence: [],
          severity: "SUPPORT",
          canBlockMerchant: false,
        },
        {
          code: "REWARDS_POINTS_HELP",
          label: "Problème de points ou récompenses",
          description: "Points manquants ou montant de récompense incorrect.",
          evidence: ["RECEIPT"],
          severity: "SUPPORT",
          canBlockMerchant: false,
        },
        other,
      ];
    case "QR":
      return [
        ...commonReasons,
        {
          code: "QR_WRONG_MERCHANT",
          label: "QR payé au mauvais commerçant",
          description: "Le QR scanné ne correspondait pas au commerçant attendu.",
          evidence: ["RECEIPT", "PHOTO"],
          severity: "DISPUTE",
          canBlockMerchant: false,
        },
        ...merchantReasons().filter((reason) => !reason.canBlockMerchant),
        other,
      ];
    case "MOBILE_MONEY":
      return [
        ...commonReasons,
        {
          code: "RECIPIENT_NOT_CREDITED",
          label: "Le destinataire n’a pas reçu l’argent",
          description: "Le débit apparaît mais le wallet Mobile Money n’a pas été crédité.",
          evidence: ["RECEIPT"],
          severity: "DISPUTE",
          canBlockMerchant: false,
        },
        {
          code: "TRANSFER_PENDING_FAILED",
          label: "Transfert en attente ou échoué",
          description: "Suivre une opération qui reste en attente ou a échoué.",
          evidence: [],
          severity: "SUPPORT",
          canBlockMerchant: false,
        },
        other,
      ];
    case "MANSA_TRANSFER":
    case "BANK_TRANSFER":
      return [
        ...commonReasons,
        {
          code: "RECIPIENT_NOT_CREDITED",
          label: "Le destinataire n’est pas crédité",
          description: "Le transfert semble parti mais le bénéficiaire ne l’a pas reçu.",
          evidence: ["RECEIPT"],
          severity: "DISPUTE",
          canBlockMerchant: false,
        },
        {
          code: "TRANSFER_PENDING_FAILED",
          label: "Transfert en attente ou échoué",
          description: "Obtenir le statut détaillé et les prochaines étapes.",
          evidence: [],
          severity: "SUPPORT",
          canBlockMerchant: false,
        },
        other,
      ];
    case "CASH_IN":
    case "CASH_OUT":
      return [
        ...commonReasons,
        {
          code: "CASH_NOT_RECEIVED",
          label: "Espèces non reçues / montant incorrect",
          description: "Signaler un écart d’espèces lors d’un dépôt ou retrait agent.",
          evidence: ["RECEIPT", "PHOTO"],
          severity: "DISPUTE",
          canBlockMerchant: false,
        },
        {
          code: "AGENT_DISPUTE",
          label: "Litige avec l’agent",
          description: "Signaler un problème avec l’agent, le point de service ou le reçu.",
          evidence: ["RECEIPT", "PHOTO", "DOCUMENT"],
          severity: "DISPUTE",
          canBlockMerchant: false,
        },
        other,
      ];
    case "GOVERNMENT":
      return [
        ...commonReasons,
        {
          code: "WRONG_GOVERNMENT_REFERENCE",
          label: "Référence administrative incorrecte",
          description: "La référence de dossier, taxe, amende ou service semble incorrecte.",
          evidence: ["RECEIPT", "DOCUMENT"],
          severity: "SUPPORT",
          canBlockMerchant: false,
        },
        {
          code: "PUBLIC_SERVICE_NOT_DELIVERED",
          label: "Service public non délivré",
          description:
            "Le paiement est confirmé mais le service ou document attendu n’a pas été délivré.",
          evidence: ["RECEIPT", "DOCUMENT"],
          severity: "DISPUTE",
          canBlockMerchant: false,
        },
        other,
      ];
    case "REFUND":
      return [
        {
          code: "REFUND_MISSING",
          label: "Remboursement non reçu",
          description: "Suivre un remboursement absent, partiel ou retardé.",
          evidence: ["RECEIPT", "DOCUMENT"],
          severity: "DISPUTE",
          canBlockMerchant: false,
        },
        ...commonReasons,
        other,
      ];
    case "RECURRING":
      return [...commonReasons, ...merchantReasons(), other];
    default:
      return [...commonReasons, other];
  }
}

export function canOfferMerchantBlocking(kind: TransactionKind): boolean {
  return kind === "CARD" || kind === "TPE" || kind === "RECURRING";
}

function supportResolutionAction(reason: TransactionHelpReason): SupportResolutionAction {
  if (reason.canBlockMerchant) return "REQUEST_MERCHANT_BLOCK";
  if (reason.code === "REFUND_MISSING") return "REQUEST_REFUND_TRACE";
  if (reason.code === "RECIPIENT_NOT_CREDITED" || reason.code === "TRANSFER_PENDING_FAILED") {
    return "REQUEST_TRANSFER_TRACE";
  }
  if (reason.code === "CASH_NOT_RECEIVED" || reason.code === "AGENT_DISPUTE") {
    return "REQUEST_AGENT_REVIEW";
  }
  if (reason.severity === "DISPUTE" || reason.severity === "FRAUD") return "OPEN_DISPUTE";
  if (reason.severity === "INFO") return "SHOW_INFORMATION";
  return "ESCALATE_SUPPORT";
}

export function getGuidedSupportFlow(reason: TransactionHelpReason): GuidedSupportFlow {
  const resolutionAction = supportResolutionAction(reason);
  return {
    reasonCode: reason.code,
    evidenceKinds: [...reason.evidence],
    resolutionAction,
    requiresServerAuthorization:
      resolutionAction === "OPEN_DISPUTE" || resolutionAction === "REQUEST_MERCHANT_BLOCK",
    createsAuditableCase: resolutionAction !== "SHOW_INFORMATION",
  };
}
