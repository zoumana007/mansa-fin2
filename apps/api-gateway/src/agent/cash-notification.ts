import type { CreateNotificationDto } from "../notification/dto/notification.dto.js";

interface CashOperationNotificationInput {
  operationType: "DEPOSIT" | "WITHDRAWAL";
  operationId: string;
  operationReference: string;
  receiptReference: string;
  recipientUserId: string;
  amount: bigint;
  feeAmount: bigint;
  customerAmount: bigint;
  currencyCode: string;
  countryCode: string;
  environment: string;
}

interface CashLifecycleNotificationInput {
  event: "AUTHORIZED" | "CANCELLED" | "EXPIRED" | "DISPUTED";
  referenceId: string;
  businessReference: string;
  recipientUserId: string;
  amount: bigint;
  feeAmount: bigint;
  currencyCode: string;
  countryCode: string;
  environment: string;
}

export function buildCashOperationNotification(
  input: CashOperationNotificationInput,
): CreateNotificationDto {
  const isDeposit = input.operationType === "DEPOSIT";
  return {
    recipientUserId: input.recipientUserId,
    type: isDeposit ? "cash.deposit.completed" : "cash.withdrawal.completed",
    category: "TRANSACTION",
    priority: "HIGH",
    sensitivity: "PRIVATE",
    title: isDeposit ? "Dépôt confirmé" : "Retrait confirmé",
    body: isDeposit
      ? `Votre dépôt de ${input.amount.toString()} ${input.currencyCode} est confirmé.`
      : `Votre retrait de ${input.amount.toString()} ${input.currencyCode} est confirmé.`,
    locale: "fr-FR",
    countryCode: input.countryCode,
    environment: input.environment,
    idempotencyKey: `cash-${input.operationType.toLowerCase()}-notification:${input.operationId}`,
    source: "cash-agent-service",
    businessReference: input.operationReference,
    correlationId: input.operationId,
    metadata: {
      operationType: input.operationType,
      receiptReference: input.receiptReference,
      amount: input.amount.toString(),
      feeAmount: input.feeAmount.toString(),
      customerAmount: input.customerAmount.toString(),
      currencyCode: input.currencyCode,
    },
  };
}

export function buildCashLifecycleNotification(
  input: CashLifecycleNotificationInput,
): CreateNotificationDto {
  const copy = {
    AUTHORIZED: {
      type: "cash.withdrawal.authorized",
      title: "Retrait autorisé",
      body: `Votre retrait de ${input.amount.toString()} ${input.currencyCode} est autorisé pour une durée limitée.`,
      priority: "HIGH" as const,
    },
    CANCELLED: {
      type: "cash.withdrawal.cancelled",
      title: "Retrait annulé",
      body: `Votre retrait de ${input.amount.toString()} ${input.currencyCode} a été annulé.`,
      priority: "HIGH" as const,
    },
    EXPIRED: {
      type: "cash.withdrawal.expired",
      title: "Autorisation expirée",
      body: `Votre autorisation de retrait de ${input.amount.toString()} ${input.currencyCode} a expiré.`,
      priority: "HIGH" as const,
    },
    DISPUTED: {
      type: "cash.operation.disputed",
      title: "Contestation enregistrée",
      body: "Votre contestation Cash a bien été enregistrée et sera examinée.",
      priority: "NORMAL" as const,
    },
  }[input.event];
  return {
    recipientUserId: input.recipientUserId,
    type: copy.type,
    category: input.event === "DISPUTED" ? "SERVICE" : "SECURITY",
    priority: copy.priority,
    sensitivity: "PRIVATE",
    title: copy.title,
    body: copy.body,
    locale: "fr-FR",
    countryCode: input.countryCode,
    environment: input.environment,
    idempotencyKey: `cash-lifecycle-${input.event.toLowerCase()}:${input.referenceId}`,
    source: "cash-agent-service",
    businessReference: input.businessReference,
    correlationId: input.referenceId,
    metadata: {
      event: input.event,
      amount: input.amount.toString(),
      feeAmount: input.feeAmount.toString(),
      currencyCode: input.currencyCode,
    },
  };
}
