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
