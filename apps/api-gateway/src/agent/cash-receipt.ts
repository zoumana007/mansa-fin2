import { maskFamilyName } from "../profile/profile-policy.js";

interface CashReceiptViewInput {
  id: string;
  publicReference: string;
  verificationCode: string;
  operationType: "DEPOSIT" | "WITHDRAWAL";
  amount: bigint;
  feeAmount: bigint;
  agentCommissionAmount: bigint;
  customerAmount: bigint;
  currencyCode: string;
  countryCode: string;
  environment: string;
  status: string;
  issuedAt: Date;
  cashAgent: { publicReference: string };
  customer: { profile: { firstName: string; lastName: string } | null };
}

const verificationCodePattern = /^[A-Za-z0-9_-]{43}$/;

export function isCashReceiptVerificationCode(value: string): boolean {
  return verificationCodePattern.test(value);
}

export function serializeCashReceipt(receipt: CashReceiptViewInput) {
  const profile = receipt.customer.profile;
  return {
    id: receipt.id,
    reference: receipt.publicReference,
    operationType: receipt.operationType,
    agentReference: receipt.cashAgent.publicReference,
    pointOfServiceReference: receipt.cashAgent.publicReference,
    customerMasked:
      profile === null
        ? "Client Mansa"
        : `${maskFamilyName(profile.firstName)} ${maskFamilyName(profile.lastName)}`,
    amount: receipt.amount.toString(),
    feeAmount: receipt.feeAmount.toString(),
    agentCommissionAmount: receipt.agentCommissionAmount.toString(),
    total: receipt.customerAmount.toString(),
    currencyCode: receipt.currencyCode,
    countryCode: receipt.countryCode,
    environment: receipt.environment,
    status: receipt.status,
    issuedAt: receipt.issuedAt,
    verificationPayload: `mansa://cash-receipts/verify/${receipt.verificationCode}`,
    supportReference: receipt.publicReference,
  };
}
