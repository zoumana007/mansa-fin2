import { createHash, randomBytes, randomUUID } from "node:crypto";
import { ConflictException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";

export const acceptedRequestPaymentSelect = {
  status: true,
  initiatedByUserId: true,
  payerWalletId: true,
  idempotencyKey: true,
  amount: true,
  feeAmount: true,
  currencyCode: true,
  publicReference: true,
  completedAt: true,
  ledgerTransactionId: true,
  transfer: {
    select: {
      status: true,
      publicReference: true,
      amount: true,
      currencyCode: true,
      receipt: { select: { id: true, publicReference: true, status: true } },
    },
  },
} as const;

interface ConfirmedPayment {
  status: string;
  initiatedByUserId: string;
  amount: bigint | string;
  feeAmount: bigint | string;
  currencyCode: string;
  publicReference: string;
  completedAt: Date | null;
  ledgerTransactionId: string | null;
}

export function paymentRequestConfirmation(payment: ConfirmedPayment | null, payer: string) {
  if (
    payment?.status !== "COMPLETED" ||
    payment.initiatedByUserId !== payer ||
    !payment.ledgerTransactionId ||
    !payment.completedAt
  )
    return null;
  return {
    paymentReference: payment.publicReference,
    amount: payment.amount.toString(),
    feesAndTaxes: payment.feeAmount.toString(),
    totalDebit: (BigInt(payment.amount) + BigInt(payment.feeAmount)).toString(),
    currencyCode: payment.currencyCode,
    completedAt: payment.completedAt.toISOString(),
  };
}

interface RequestReceiptLink {
  status: string;
  publicReference: string;
  amount: bigint;
  currencyCode: string;
  receipt: { id: string; publicReference: string; status: string } | null;
}

export function paymentRequestReceipt(transfer: RequestReceiptLink | null | undefined) {
  if (transfer?.status !== "COMPLETED" || transfer.receipt?.status !== "ISSUED") return null;
  return {
    id: transfer.receipt.id,
    reference: transfer.receipt.publicReference,
    operationReference: transfer.publicReference,
    amount: transfer.amount.toString(),
    currencyCode: transfer.currencyCode,
  };
}

/** Projects an already posted internal payment into the standard private transfer receipt. */
export async function issueRequestTransferReceipt(
  database: Prisma.TransactionClient,
  payment: ConfirmedPayment & { id: string },
  context: {
    requestId: string;
    payerUserId: string;
    requesterUserId: string;
    requesterHandle: string;
    payerWalletId: string;
    amount: string;
    currencyCode: string;
    countryCode: string;
    environment: string;
    reason: string | null;
    feeAmount: bigint;
    taxAmount: bigint;
  },
) {
  if (
    paymentRequestConfirmation(payment, context.payerUserId) === null ||
    payment.amount.toString() !== context.amount ||
    payment.currencyCode !== context.currencyCode ||
    BigInt(payment.feeAmount) !== context.feeAmount + context.taxAmount
  )
    throw new ConflictException("Payment evidence does not match the request");

  const amount = BigInt(context.amount);
  const transfer = await database.transfer.create({
    data: {
      publicReference: `trf_${randomUUID().replaceAll("-", "")}`,
      status: "COMPLETED",
      paymentId: payment.id,
      senderWalletId: context.payerWalletId,
      recipientUserId: context.requesterUserId,
      recipientHandle: context.requesterHandle,
      amount,
      currencyCode: context.currencyCode,
      countryCode: context.countryCode,
      environment: context.environment,
      idempotencyKey: `request-receipt:${randomUUID()}`,
      requestHash: createHash("sha256")
        .update(JSON.stringify([context.requestId, payment.id]))
        .digest("hex"),
      message: context.reason,
      initiatedByUserId: context.payerUserId,
      completedAt: payment.completedAt,
    },
    select: { id: true, publicReference: true, status: true, amount: true, currencyCode: true },
  });
  const receipt = await database.transferReceipt.create({
    data: {
      publicReference: `trr_${randomUUID().replaceAll("-", "")}`,
      verificationCode: randomBytes(32).toString("base64url"),
      transferId: transfer.id,
      senderUserId: context.payerUserId,
      recipientUserId: context.requesterUserId,
      amount,
      feeAmount: context.feeAmount,
      taxAmount: context.taxAmount,
      totalAmount: amount + context.feeAmount + context.taxAmount,
      currencyCode: context.currencyCode,
      countryCode: context.countryCode,
      environment: context.environment,
    },
    select: { id: true, publicReference: true, status: true },
  });
  await database.transferAudit.create({
    data: {
      transferId: transfer.id,
      actorUserId: context.payerUserId,
      action: "transfer.payment_request.receipt_issued",
      details: {
        requestId: context.requestId,
        paymentId: payment.id,
        receiptReference: receipt.publicReference,
      },
    },
  });
  const link = paymentRequestReceipt({ ...transfer, receipt });
  if (link === null) throw new ConflictException("Payment receipt was not issued");
  return link;
}
