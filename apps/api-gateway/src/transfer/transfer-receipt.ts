import { maskFamilyName } from "../profile/profile-policy.js";

interface TransferReceiptViewInput {
  id: string;
  publicReference: string;
  verificationCode: string;
  amount: bigint;
  feeAmount: bigint;
  taxAmount: bigint;
  totalAmount: bigint;
  currencyCode: string;
  countryCode: string;
  environment: string;
  status: string;
  issuedAt: Date;
  transfer: {
    publicReference: string;
    status: string;
    completedAt: Date | null;
    message: string | null;
  };
  sender: { profile: { firstName: string; lastName: string } | null };
  recipient: { profile: { firstName: string; lastName: string; mansaIdentifier: string } | null };
}

const verificationCodePattern = /^[A-Za-z0-9_-]{43}$/;

function maskedName(profile: { firstName: string; lastName: string } | null): string {
  return profile === null
    ? "Client Mansa"
    : `${maskFamilyName(profile.firstName)} ${maskFamilyName(profile.lastName)}`;
}

export function isTransferReceiptVerificationCode(value: string): boolean {
  return verificationCodePattern.test(value);
}

export function serializeTransferReceipt(receipt: TransferReceiptViewInput) {
  return {
    id: receipt.id,
    reference: receipt.publicReference,
    transferReference: receipt.transfer.publicReference,
    transferStatus: receipt.transfer.status,
    completedAt: receipt.transfer.completedAt,
    message: receipt.transfer.message,
    senderMasked: maskedName(receipt.sender.profile),
    recipientMasked: maskedName(receipt.recipient.profile),
    recipientHandle: receipt.recipient.profile?.mansaIdentifier ?? null,
    amount: receipt.amount.toString(),
    feeAmount: receipt.feeAmount.toString(),
    taxAmount: receipt.taxAmount.toString(),
    totalAmount: receipt.totalAmount.toString(),
    currencyCode: receipt.currencyCode,
    countryCode: receipt.countryCode,
    environment: receipt.environment,
    status: receipt.status,
    issuedAt: receipt.issuedAt,
    verificationPayload: `mansa://transfer-receipts/verify/${receipt.verificationCode}`,
    supportReference: receipt.publicReference,
  };
}

export function serializePublicTransferReceipt(receipt: TransferReceiptViewInput) {
  return {
    verification: "VALID" as const,
    documentType: "TRANSFER_RECEIPT" as const,
    issuer: "MANSA",
    status: receipt.status,
    issuedAt: receipt.issuedAt,
    referenceMasked: `${receipt.publicReference.slice(0, 8)}…`,
    holderMasked: maskedName(receipt.sender.profile),
  };
}
