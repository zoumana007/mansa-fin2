import type { CreateNotificationDto } from "../notification/dto/notification.dto.js";

interface TransferNotificationInput {
  audience: "SENDER" | "RECIPIENT";
  recipientUserId: string;
  transferId: string;
  transferReference: string;
  receiptReference: string;
  amount: bigint;
  currencyCode: string;
  countryCode: string;
  environment: string;
}

interface TransferReviewNotificationInput {
  recipientUserId: string;
  transferId: string;
  transferReference: string;
  decision: "APPROVE" | "REJECT";
  countryCode: string;
  environment: string;
}

interface TransferCancellationNotificationInput {
  recipientUserId: string;
  transferId: string;
  transferReference: string;
  countryCode: string;
  environment: string;
}

export function buildCompletedTransferNotification(
  input: TransferNotificationInput,
): CreateNotificationDto {
  const sender = input.audience === "SENDER";
  return {
    recipientUserId: input.recipientUserId,
    type: sender ? "transfer.mansa.completed" : "transfer.mansa.received",
    category: "TRANSACTION",
    priority: "HIGH",
    sensitivity: "PRIVATE",
    title: sender ? "Transfert confirmé" : "Transfert reçu",
    body: sender
      ? `Votre transfert de ${input.amount.toString()} ${input.currencyCode} est confirmé.`
      : `Vous avez reçu un transfert de ${input.amount.toString()} ${input.currencyCode}.`,
    locale: "fr-FR",
    countryCode: input.countryCode,
    environment: input.environment,
    idempotencyKey: `mansa-transfer-notification:${input.transferId}:${input.audience.toLowerCase()}`,
    source: "transfer-service",
    businessReference: input.transferReference,
    correlationId: input.transferId,
    metadata: {
      audience: input.audience,
      receiptReference: input.receiptReference,
      amount: input.amount.toString(),
      currencyCode: input.currencyCode,
    },
  };
}

export function buildTransferReviewNotification(
  input: TransferReviewNotificationInput,
): CreateNotificationDto {
  const approved = input.decision === "APPROVE";
  return {
    recipientUserId: input.recipientUserId,
    type: approved ? "transfer.mansa.review_approved" : "transfer.mansa.review_rejected",
    category: "TRANSACTION",
    priority: "HIGH",
    sensitivity: "PRIVATE",
    title: approved ? "Transfert à confirmer" : "Transfert non autorisé",
    body: approved
      ? "Votre transfert a été examiné. Vérifiez le nouveau devis et confirmez-le pour continuer."
      : "Votre transfert n’a pas été autorisé. Aucun montant n’a été débité.",
    locale: "fr-FR",
    countryCode: input.countryCode,
    environment: input.environment,
    idempotencyKey: `mansa-transfer-review:${input.transferId}:${input.decision.toLowerCase()}`,
    source: "transfer-service",
    businessReference: input.transferReference,
    correlationId: input.transferId,
    metadata: { decision: input.decision },
  };
}

export function buildTransferCancellationNotification(
  input: TransferCancellationNotificationInput,
): CreateNotificationDto {
  return {
    recipientUserId: input.recipientUserId,
    type: "transfer.mansa.cancelled",
    category: "TRANSACTION",
    priority: "NORMAL",
    sensitivity: "PRIVATE",
    title: "Transfert annulé",
    body: "Votre transfert non exécuté a été annulé. Aucun montant n’a été débité.",
    locale: "fr-FR",
    countryCode: input.countryCode,
    environment: input.environment,
    idempotencyKey: `mansa-transfer-cancelled:${input.transferId}`,
    source: "transfer-service",
    businessReference: input.transferReference,
    correlationId: input.transferId,
    metadata: { outcome: "CANCELLED" },
  };
}
