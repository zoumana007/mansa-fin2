import type { ClientPaymentRequest, ClientPaymentRequestQuote } from "./transfers";

export interface PaymentRequestIntent {
  reference: string;
  currencyCode: string;
  command: {
    payerWalletId: string;
    idempotencyKey: string;
    pricingRuleId: string;
    amount: string;
    expectedTotalDebit: string;
  };
}
const money = /^[1-9]\d{0,38}$/;
const nonnegative = /^(?:0|[1-9]\d{0,38})$/;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const referencePattern = /^cpr_[\da-f]{32}$/;

export function buildPaymentRequestIntent(
  item: ClientPaymentRequest,
  quote: ClientPaymentRequestQuote,
  payerWalletId: string,
  idempotencyKey: string,
) {
  if (
    item.audience !== "RECEIVED" ||
    item.status !== "ACTIVE" ||
    !referencePattern.test(item.publicReference) ||
    quote.publicReference !== item.publicReference ||
    quote.currencyCode !== item.currencyCode ||
    (item.amount !== null && item.amount !== quote.amount) ||
    !money.test(quote.amount) ||
    !money.test(quote.totalDebit) ||
    !nonnegative.test(quote.feeAmount) ||
    !nonnegative.test(quote.taxAmount) ||
    !uuid.test(quote.pricingRuleId) ||
    BigInt(quote.totalDebit) !==
      BigInt(quote.amount) + BigInt(quote.feeAmount) + BigInt(quote.taxAmount)
  )
    throw new Error("Le devis ne correspond pas à cette demande.");
  return {
    reference: item.publicReference,
    currencyCode: quote.currencyCode,
    command: {
      payerWalletId,
      idempotencyKey,
      pricingRuleId: quote.pricingRuleId,
      amount: quote.amount,
      expectedTotalDebit: quote.totalDebit,
    },
  } satisfies PaymentRequestIntent;
}

export function parsePaymentRequestIntent(
  raw: string | null,
  wallet: string,
): PaymentRequestIntent | null {
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  if (
    typeof value !== "object" ||
    value === null ||
    !("version" in value) ||
    value.version !== 1 ||
    !("reference" in value) ||
    typeof value.reference !== "string" ||
    !referencePattern.test(value.reference) ||
    !("currencyCode" in value) ||
    typeof value.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(value.currencyCode) ||
    !("command" in value) ||
    typeof value.command !== "object" ||
    value.command === null
  )
    throw new Error("Demande locale invalide.");
  const cmd = value.command;
  if (
    !("payerWalletId" in cmd) ||
    cmd.payerWalletId !== wallet ||
    !("idempotencyKey" in cmd) ||
    typeof cmd.idempotencyKey !== "string" ||
    !/^client-payment-request-[a-z0-9-]{1,80}$/.test(cmd.idempotencyKey) ||
    !("pricingRuleId" in cmd) ||
    typeof cmd.pricingRuleId !== "string" ||
    !uuid.test(cmd.pricingRuleId) ||
    !("amount" in cmd) ||
    typeof cmd.amount !== "string" ||
    !money.test(cmd.amount) ||
    !("expectedTotalDebit" in cmd) ||
    typeof cmd.expectedTotalDebit !== "string" ||
    !money.test(cmd.expectedTotalDebit) ||
    BigInt(cmd.expectedTotalDebit) < BigInt(cmd.amount)
  )
    throw new Error("Demande locale invalide.");
  return {
    reference: value.reference,
    currencyCode: value.currencyCode,
    command: {
      payerWalletId: wallet,
      idempotencyKey: cmd.idempotencyKey,
      pricingRuleId: cmd.pricingRuleId,
      amount: cmd.amount,
      expectedTotalDebit: cmd.expectedTotalDebit,
    },
  };
}
