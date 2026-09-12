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
