import { maskFamilyName } from "../profile/profile-policy.js";

interface PaymentReceiptViewInput {
  id: string;
  publicReference: string;
  verificationCode: string;
  amount: bigint;
  feeAmount: bigint;
  totalAmount: bigint;
  currencyCode: string;
  countryCode: string;
  environment: string;
  status: string;
  issuedAt: Date;
  payment: { publicReference: string; type: string; status: string };
  merchantProfile: { publicReference: string; tradeName: string };
  payer: { profile: { firstName: string; lastName: string } | null };
}

const verificationCodePattern = /^[A-Za-z0-9_-]{43}$/;

export function isPaymentReceiptVerificationCode(value: string): boolean {
  return verificationCodePattern.test(value);
}

export function serializePaymentReceipt(receipt: PaymentReceiptViewInput) {
  const profile = receipt.payer.profile;
  return {
    id: receipt.id,
    reference: receipt.publicReference,
    paymentReference: receipt.payment.publicReference,
    paymentType: receipt.payment.type,
    paymentStatus: receipt.payment.status,
    merchant: {
      reference: receipt.merchantProfile.publicReference,
      tradeName: receipt.merchantProfile.tradeName,
    },
    payerMasked:
      profile === null
        ? "Client Mansa"
        : `${maskFamilyName(profile.firstName)} ${maskFamilyName(profile.lastName)}`,
    amount: receipt.amount.toString(),
    feeAmount: receipt.feeAmount.toString(),
    totalAmount: receipt.totalAmount.toString(),
    currencyCode: receipt.currencyCode,
    countryCode: receipt.countryCode,
    environment: receipt.environment,
    status: receipt.status,
    issuedAt: receipt.issuedAt,
    verificationPayload: `mansa://payment-receipts/verify/${receipt.verificationCode}`,
    supportReference: receipt.publicReference,
  };
}
