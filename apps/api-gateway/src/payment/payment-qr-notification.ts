import type { CreateNotificationDto } from "../notification/dto/notification.dto.js";

interface QrPaymentNotificationInput {
  audience: "PAYER" | "MERCHANT";
  recipientUserId: string;
  paymentId: string;
  paymentReference: string;
  receiptReference: string;
  merchantReference: string;
  merchantTradeName: string;
  amount: bigint;
  currencyCode: string;
  countryCode: string;
  environment: string;
}

export function buildQrPaymentNotification(
  input: QrPaymentNotificationInput,
): CreateNotificationDto {
  const payer = input.audience === "PAYER";
  return {
    recipientUserId: input.recipientUserId,
    type: payer ? "payment.qr.completed" : "merchant.qr.payment.received",
    category: "TRANSACTION",
    priority: "HIGH",
    sensitivity: "PRIVATE",
    title: payer ? "Paiement confirmé" : "Paiement reçu",
    body: payer
      ? `Votre paiement de ${input.amount.toString()} ${input.currencyCode} chez ${input.merchantTradeName} est confirmé.`
      : `Un paiement de ${input.amount.toString()} ${input.currencyCode} a été reçu.`,
    locale: "fr-FR",
    countryCode: input.countryCode,
    environment: input.environment,
    idempotencyKey: `qr-payment-notification:${input.paymentId}:${input.audience.toLowerCase()}`,
    source: "payment-service",
    businessReference: input.paymentReference,
    correlationId: input.paymentId,
    metadata: {
      audience: input.audience,
      receiptReference: input.receiptReference,
      merchantReference: input.merchantReference,
      amount: input.amount.toString(),
      currencyCode: input.currencyCode,
    },
  };
}
