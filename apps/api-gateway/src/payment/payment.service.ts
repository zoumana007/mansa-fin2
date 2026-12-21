import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import type { Environment } from "../config/environment.js";
import { PrismaService } from "../database/prisma.service.js";
import {
  isSerializationConflict,
  withSerializationRetry,
} from "../database/serialization-retry.js";
import {
  executeFinancialIdempotency,
  requireIdempotencyKey,
} from "../database/financial-idempotency.js";
import type { Prisma } from "../generated/prisma/client.js";
import { LedgerService } from "../ledger/ledger.service.js";
import { isPostedLedgerResult } from "../ledger/ledger-policy.js";
import { hashMerchantQrNonce, verifyMerchantQr } from "../merchant/merchant-qr.js";
import { NotificationService } from "../notification/notification.service.js";

function requiredLedgerAccount(accountId: string | undefined): string {
  if (accountId === undefined)
    throw new BadRequestException("Ledger account configuration is incomplete");
  return accountId;
}
import type { CreateInternalPaymentDto, CreateQrPaymentDto } from "./dto/payment.dto.js";
import { hasSufficientExactLedgerBalance, ledgerBalanceSum } from "../ledger/ledger-balance.js";
import { buildQrPaymentNotification } from "./payment-qr-notification.js";
import { isPaymentReceiptVerificationCode, serializePaymentReceipt } from "./payment-receipt.js";

export type CreateInternalPaymentWithFee = CreateInternalPaymentDto & {
  feeAmount?: string;
  feeRevenueLedgerAccountId?: string;
  taxAmount?: string;
  taxLedgerAccountId?: string;
  commissionAmount?: string;
  commissionLedgerAccountId?: string;
};

function hashRequest(input: CreateInternalPaymentWithFee): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.payerWalletId,
        input.payeeWalletId,
        input.amount,
        input.currencyCode,
        input.countryCode,
        input.environment,
        input.description,
        ...(input.feeAmount === undefined
          ? []
          : [
              input.feeAmount,
              input.feeRevenueLedgerAccountId,
              input.taxAmount,
              input.taxLedgerAccountId,
              input.commissionAmount,
              input.commissionLedgerAccountId,
            ]),
      ]),
    )
    .digest("hex");
}

function hashQrRequest(input: CreateQrPaymentDto, qrReference: string): string {
  return createHash("sha256")
    .update(JSON.stringify([input.payerWalletId, qrReference, input.description]))
    .digest("hex");
}

function uniqueError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly config: ConfigService<Environment, true>,
    private readonly notifications: NotificationService,
  ) {}

  async createInternalIdempotent(
    input: CreateInternalPaymentDto,
    userId: string,
    headerKey: unknown,
  ) {
    const key = requireIdempotencyKey(headerKey);
    if (key !== input.idempotencyKey)
      throw new ConflictException("Header and body idempotency keys must match");
    try {
      const response = await withSerializationRetry(() =>
        executeFinancialIdempotency(
          this.prisma,
          { userId, route: "POST /v1/payments/internal", key, request: Object.assign({}, input) },
          async (database) => {
            const payment = await this.createInternalWithClient(database, input, userId);
            // Same JSON representation on the first response and every replay.
            const body = JSON.parse(JSON.stringify(payment)) as Prisma.JsonValue;
            return { status: 201, body };
          },
          "Serializable",
        ),
      );
      return response.body;
    } catch (error) {
      if (isSerializationConflict(error))
        throw new ConflictException("Payment was modified concurrently; retry safely");
      throw error;
    }
  }

  async createInternal(input: CreateInternalPaymentDto, userId: string) {
    if (input.payerWalletId === input.payeeWalletId)
      throw new BadRequestException("Payer and payee wallets must differ");
    const hash = hashRequest(input);
    const existing = await this.findIdempotent(input.environment, userId, input.idempotencyKey);
    if (existing !== null) return this.resolveIdempotent(existing, hash, userId);
    try {
      return await this.prisma.$transaction(
        (database) => this.createInternalWithClient(database, input, userId, hash),
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isSerializationConflict(error))
        throw new ConflictException("Payment was modified concurrently; retry safely");
      if (!uniqueError(error)) throw error;
      const concurrent = await this.findIdempotent(input.environment, userId, input.idempotencyKey);
      if (concurrent === null) throw error;
      return this.resolveIdempotent(concurrent, hash, userId);
    }
  }

  async createInternalWithClient(
    database: Prisma.TransactionClient,
    input: CreateInternalPaymentWithFee,
    userId: string,
    hash = hashRequest(input),
  ) {
    if (input.payerWalletId === input.payeeWalletId)
      throw new BadRequestException("Payer and payee wallets must differ");
    const existing = await database.payment.findUnique({
      where: {
        environment_initiatedByUserId_idempotencyKey: {
          environment: input.environment,
          initiatedByUserId: userId,
          idempotencyKey: input.idempotencyKey,
        },
      },
    });
    if (existing !== null) return this.resolveIdempotent(existing, hash, userId);

    const wallets = await database.wallet.findMany({
      where: {
        id: { in: [input.payerWalletId, input.payeeWalletId] },
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
      },
      select: { id: true, ownerUserId: true, status: true, ledgerAccountId: true },
    });
    const payer = wallets.find(({ id }) => id === input.payerWalletId);
    const payee = wallets.find(({ id }) => id === input.payeeWalletId);
    if (payer === undefined || payee === undefined)
      throw new BadRequestException("Wallet context does not match payment");
    if (payer.ownerUserId !== userId)
      throw new ForbiddenException("Payer wallet does not belong to authenticated user");
    if (payer.status !== "ACTIVE" || (payee.status !== "ACTIVE" && payee.status !== "LIMITED"))
      throw new BadRequestException("Wallet is not available for this payment");
    const balances = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: payer.ledgerAccountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    const feeAmount = BigInt(input.feeAmount ?? "0");
    const taxAmount = BigInt(input.taxAmount ?? "0");
    const commissionAmount = BigInt(input.commissionAmount ?? "0");
    if (
      feeAmount < commissionAmount ||
      (feeAmount === 0n &&
        (input.feeRevenueLedgerAccountId !== undefined || commissionAmount !== 0n)) ||
      (taxAmount === 0n && input.taxLedgerAccountId !== undefined) ||
      (feeAmount > 0n && input.feeRevenueLedgerAccountId === undefined) ||
      (taxAmount > 0n && input.taxLedgerAccountId === undefined) ||
      (commissionAmount > 0n && input.commissionLedgerAccountId === undefined)
    )
      throw new BadRequestException("Invalid internal payment pricing configuration");
    const totalDebit = BigInt(input.amount) + feeAmount + taxAmount;
    if (!hasSufficientExactLedgerBalance(balances, totalDebit))
      throw new BadRequestException("Insufficient available balance");
    const payment = await database.payment.create({
      data: {
        publicReference: `pay_${randomUUID().replaceAll("-", "")}`,
        status: "PROCESSING",
        payerWalletId: payer.id,
        payeeWalletId: payee.id,
        amount: BigInt(input.amount),
        feeAmount: feeAmount + taxAmount,
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
        idempotencyKey: input.idempotencyKey,
        requestHash: hash,
        description: input.description,
        initiatedByUserId: userId,
      },
      select: { id: true, publicReference: true },
    });
    const ledgerTransaction = await this.ledger.postTransactionWithClient(
      database,
      {
        journalCode: "GENERAL",
        type: "INTERNAL_PAYMENT",
        businessReference: payment.publicReference,
        idempotencyKey: `payment:${input.idempotencyKey}`,
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
        description: input.description,
        correlationId: payment.id,
        source: "payment-service",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: payer.ledgerAccountId,
            direction: "DEBIT",
            amount: totalDebit.toString(),
            label: input.description,
          },
          ...(feeAmount > commissionAmount
            ? [
                {
                  accountId: requiredLedgerAccount(input.feeRevenueLedgerAccountId),
                  direction: "CREDIT" as const,
                  amount: (feeAmount - commissionAmount).toString(),
                  label: `Frais ${input.description}`,
                },
              ]
            : []),
          ...(commissionAmount > 0n
            ? [
                {
                  accountId: requiredLedgerAccount(input.commissionLedgerAccountId),
                  direction: "CREDIT" as const,
                  amount: commissionAmount.toString(),
                  label: `Commission ${input.description}`,
                },
              ]
            : []),
          ...(taxAmount > 0n
            ? [
                {
                  accountId: requiredLedgerAccount(input.taxLedgerAccountId),
                  direction: "CREDIT" as const,
                  amount: taxAmount.toString(),
                  label: `Taxe ${input.description}`,
                },
              ]
            : []),
          {
            accountId: payee.ledgerAccountId,
            direction: "CREDIT",
            amount: input.amount,
            label: input.description,
          },
        ],
      },
      userId,
    );
    if (!isPostedLedgerResult(ledgerTransaction))
      throw new ConflictException("Ledger transaction could not be reloaded");
    const completed = await database.payment.update({
      where: { id: payment.id },
      data: {
        status: "COMPLETED",
        ledgerTransactionId: ledgerTransaction.id,
        completedAt: new Date(),
      },
    });
    await database.paymentAudit.create({
      data: {
        paymentId: payment.id,
        actorUserId: userId,
        action: "payment.internal.complete",
        details: { ledgerTransactionId: ledgerTransaction.id, requestHash: hash },
      },
    });
    return this.serialize(completed);
  }

  async createQrIdempotent(input: CreateQrPaymentDto, userId: string, headerKey: unknown) {
    const key = requireIdempotencyKey(headerKey);
    if (key !== input.idempotencyKey)
      throw new ConflictException("Header and body idempotency keys must match");
    const payload = verifyMerchantQr(
      input.qrPayload,
      this.config.get("TOKEN_HASH_SECRET", { infer: true }),
    );
    if (payload === null) throw new BadRequestException("Invalid or expired merchant QR");
    const hash = hashQrRequest(input, payload.qrReference);
    try {
      const response = await withSerializationRetry(() =>
        executeFinancialIdempotency(
          this.prisma,
          { userId, route: "POST /v1/payments/qr", key, request: Object.assign({}, input) },
          async (database) => {
            const payment = await this.createQrWithClient(database, input, userId, payload, hash);
            return { status: 201, body: JSON.parse(JSON.stringify(payment)) as Prisma.JsonValue };
          },
          "Serializable",
        ),
      );
      return response.body;
    } catch (error) {
      if (isSerializationConflict(error))
        throw new ConflictException("QR payment was modified concurrently; retry safely");
      throw error;
    }
  }

  async createQr(input: CreateQrPaymentDto, userId: string) {
    const payload = verifyMerchantQr(
      input.qrPayload,
      this.config.get("TOKEN_HASH_SECRET", { infer: true }),
    );
    if (payload === null) throw new BadRequestException("Invalid or expired merchant QR");
    const hash = hashQrRequest(input, payload.qrReference);
    const existing = await this.findQrIdempotent(payload.environment, userId, input.idempotencyKey);
    if (existing !== null) return this.resolveQrIdempotent(existing, hash, userId);
    // An expired QR can identify an existing outcome, never authorize a new payment.
    if (new Date(payload.expiresAt) <= new Date())
      throw new BadRequestException("Invalid or expired merchant QR");
    try {
      return await this.prisma.$transaction(
        (database) => this.createQrWithClient(database, input, userId, payload, hash),
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isSerializationConflict(error))
        throw new ConflictException("QR payment was modified concurrently; retry safely");
      if (!uniqueError(error)) throw error;
      const concurrent = await this.findQrIdempotent(
        payload.environment,
        userId,
        input.idempotencyKey,
      );
      if (concurrent === null) throw error;
      return this.resolveQrIdempotent(concurrent, hash, userId);
    }
  }

  private async createQrWithClient(
    database: Prisma.TransactionClient,
    input: CreateQrPaymentDto,
    userId: string,
    payload: NonNullable<ReturnType<typeof verifyMerchantQr>>,
    hash: string,
  ) {
    const existing = await database.payment.findUnique({
      where: {
        environment_initiatedByUserId_idempotencyKey: {
          environment: payload.environment,
          initiatedByUserId: userId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      include: { receipt: { select: { id: true, publicReference: true } } },
    });
    if (existing !== null) return this.resolveQrIdempotent(existing, hash, userId);
    if (new Date(payload.expiresAt) <= new Date())
      throw new BadRequestException("Invalid or expired merchant QR");

    const qr = await database.merchantQrCode.findUnique({
      where: { publicReference: payload.qrReference },
      include: { merchantProfile: true },
    });
    if (qr === null) throw new BadRequestException("Invalid merchant QR");
    if (qr.status === "CONSUMED" || qr.paymentId !== null)
      throw new ConflictException("Merchant QR was already consumed");
    if (
      qr.status !== "ACTIVE" ||
      qr.expiresAt <= new Date() ||
      qr.merchantProfile.status !== "ACTIVE" ||
      qr.merchantProfile.kybStatus !== "APPROVED" ||
      qr.nonceHash !== hashMerchantQrNonce(payload.nonce) ||
      qr.amount.toString() !== payload.amount ||
      qr.currencyCode !== payload.currencyCode ||
      qr.countryCode !== payload.countryCode ||
      qr.environment !== payload.environment ||
      qr.expiresAt.toISOString() !== payload.expiresAt ||
      qr.transactionReference !== payload.transactionReference ||
      qr.merchantProfile.publicReference !== payload.merchantReference
    )
      throw new BadRequestException("Invalid, expired or consumed merchant QR");
    const wallets = await database.wallet.findMany({
      where: {
        id: { in: [input.payerWalletId, qr.merchantProfile.settlementWalletId] },
        currencyCode: qr.currencyCode,
        countryCode: qr.countryCode,
        environment: qr.environment,
      },
      select: { id: true, ownerUserId: true, status: true, ledgerAccountId: true },
    });
    const payer = wallets.find(({ id }) => id === input.payerWalletId);
    const payee = wallets.find(({ id }) => id === qr.merchantProfile.settlementWalletId);
    if (payer === undefined || payee === undefined || payer.id === payee.id)
      throw new BadRequestException("Wallet context does not match QR payment");
    if (payer.ownerUserId !== userId)
      throw new ForbiddenException("Payer wallet does not belong to authenticated user");
    if (payer.status !== "ACTIVE" || (payee.status !== "ACTIVE" && payee.status !== "LIMITED"))
      throw new BadRequestException("Wallet is not available for this payment");
    const balances = await database.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId: payer.ledgerAccountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    if (!hasSufficientExactLedgerBalance(balances, qr.amount))
      throw new BadRequestException("Insufficient available balance");
    const payment = await database.payment.create({
      data: {
        publicReference: `pay_${randomUUID().replaceAll("-", "")}`,
        type: "QR",
        status: "PROCESSING",
        payerWalletId: payer.id,
        payeeWalletId: payee.id,
        amount: qr.amount,
        currencyCode: qr.currencyCode,
        countryCode: qr.countryCode,
        environment: qr.environment,
        idempotencyKey: input.idempotencyKey,
        requestHash: hash,
        description: input.description,
        initiatedByUserId: userId,
      },
      select: { id: true, publicReference: true },
    });
    const ledgerTransaction = await this.ledger.postTransactionWithClient(
      database,
      {
        journalCode: "GENERAL",
        type: "QR_PAYMENT",
        businessReference: payment.publicReference,
        idempotencyKey: `payment:${input.idempotencyKey}`,
        currencyCode: qr.currencyCode,
        countryCode: qr.countryCode,
        environment: qr.environment,
        description: input.description,
        correlationId: payment.id,
        source: "payment-service",
        effectiveAt: new Date().toISOString(),
        metadata: {
          qrReference: qr.publicReference,
          merchantReference: qr.merchantProfile.publicReference,
          transactionReference: qr.transactionReference,
        },
        entries: [
          {
            accountId: payer.ledgerAccountId,
            direction: "DEBIT",
            amount: qr.amount.toString(),
            label: input.description,
          },
          {
            accountId: payee.ledgerAccountId,
            direction: "CREDIT",
            amount: qr.amount.toString(),
            label: input.description,
          },
        ],
      },
      userId,
    );
    if (!isPostedLedgerResult(ledgerTransaction))
      throw new ConflictException("Ledger transaction could not be reloaded");
    const consumedAt = new Date();
    const consumed = await database.merchantQrCode.updateMany({
      where: {
        id: qr.id,
        status: "ACTIVE",
        paymentId: null,
        consumedAt: null,
        expiresAt: { gt: consumedAt },
      },
      data: { status: "CONSUMED", paymentId: payment.id, consumedAt },
    });
    if (consumed.count !== 1) throw new ConflictException("Merchant QR was already consumed");
    const completed = await database.payment.update({
      where: { id: payment.id },
      data: {
        status: "COMPLETED",
        ledgerTransactionId: ledgerTransaction.id,
        completedAt: consumedAt,
      },
    });
    const receipt = await database.paymentReceipt.create({
      data: {
        publicReference: `rcp_${randomUUID().replaceAll("-", "")}`,
        verificationCode: randomBytes(32).toString("base64url"),
        paymentId: payment.id,
        merchantProfileId: qr.merchantProfileId,
        payerUserId: userId,
        amount: completed.amount,
        feeAmount: completed.feeAmount,
        totalAmount: completed.amount + completed.feeAmount,
        currencyCode: completed.currencyCode,
        countryCode: completed.countryCode,
        environment: completed.environment,
      },
    });
    await this.notifications.createWithClient(
      database,
      buildQrPaymentNotification({
        audience: "PAYER",
        recipientUserId: userId,
        paymentId: payment.id,
        paymentReference: payment.publicReference,
        receiptReference: receipt.publicReference,
        merchantReference: qr.merchantProfile.publicReference,
        merchantTradeName: qr.merchantProfile.tradeName,
        amount: completed.amount,
        currencyCode: completed.currencyCode,
        countryCode: completed.countryCode,
        environment: completed.environment,
      }),
      userId,
    );
    await this.notifications.createWithClient(
      database,
      buildQrPaymentNotification({
        audience: "MERCHANT",
        recipientUserId: qr.merchantProfile.ownerUserId,
        paymentId: payment.id,
        paymentReference: payment.publicReference,
        receiptReference: receipt.publicReference,
        merchantReference: qr.merchantProfile.publicReference,
        merchantTradeName: qr.merchantProfile.tradeName,
        amount: completed.amount,
        currencyCode: completed.currencyCode,
        countryCode: completed.countryCode,
        environment: completed.environment,
      }),
      userId,
    );
    await Promise.all([
      database.paymentAudit.create({
        data: {
          paymentId: payment.id,
          actorUserId: userId,
          action: "payment.qr.complete",
          details: {
            ledgerTransactionId: ledgerTransaction.id,
            qrReference: qr.publicReference,
            requestHash: hash,
          },
        },
      }),
      database.merchantAudit.create({
        data: {
          merchantProfileId: qr.merchantProfileId,
          actorUserId: userId,
          action: "merchant.qr.consume",
          previousValue: { status: "ACTIVE" },
          newValue: {
            status: "CONSUMED",
            paymentReference: payment.publicReference,
            consumedAt: consumedAt.toISOString(),
          },
        },
      }),
    ]);
    return {
      ...this.serialize(completed),
      receiptId: receipt.id,
      receiptReference: receipt.publicReference,
    };
  }

  /** Resolves the original request without creating a payment or touching the ledger. */
  async resolvePendingQr(input: CreateQrPaymentDto, userId: string, now = new Date()) {
    const payload = verifyMerchantQr(
      input.qrPayload,
      this.config.get("TOKEN_HASH_SECRET", { infer: true }),
    );
    if (payload === null) throw new BadRequestException("Invalid merchant QR");
    const hash = hashQrRequest(input, payload.qrReference);
    const existing = await this.findQrIdempotent(payload.environment, userId, input.idempotencyKey);
    if (existing !== null)
      return {
        state: "COMPLETED" as const,
        payment: this.resolveQrIdempotent(existing, hash, userId),
      };

    const wallet = await this.prisma.wallet.findFirst({
      where: {
        id: input.payerWalletId,
        ownerUserId: userId,
        environment: payload.environment,
        countryCode: payload.countryCode,
        currencyCode: payload.currencyCode,
      },
      select: { id: true },
    });
    if (wallet === null) throw new NotFoundException("Wallet not found");
    const unknown = { state: "UNKNOWN" as const };
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const qr = await database.merchantQrCode.findFirst({
            where: {
              publicReference: payload.qrReference,
              environment: payload.environment,
              nonceHash: hashMerchantQrNonce(payload.nonce),
            },
            select: {
              id: true,
              merchantProfileId: true,
              status: true,
              expiresAt: true,
              paymentId: true,
              consumedAt: true,
            },
          });
          if (qr?.paymentId !== null || qr.consumedAt !== null) return unknown;
          if (qr.status === "EXPIRED" || qr.status === "CANCELLED")
            return { state: "NOT_EXECUTED" as const };
          if (qr.status !== "ACTIVE" || qr.expiresAt > now) return unknown;
          // Competes with the payment's own conditional consume on the same row. Only the winner commits.
          const expired = await database.merchantQrCode.updateMany({
            where: {
              id: qr.id,
              status: "ACTIVE",
              paymentId: null,
              consumedAt: null,
              expiresAt: { lte: now },
            },
            data: { status: "EXPIRED" },
          });
          if (expired.count !== 1) return unknown;
          await database.merchantAudit.create({
            data: {
              merchantProfileId: qr.merchantProfileId,
              actorUserId: userId,
              action: "merchant.qr.expire",
              previousValue: { status: "ACTIVE" },
              newValue: { status: "EXPIRED", qrReference: payload.qrReference },
            },
          });
          return { state: "NOT_EXECUTED" as const };
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isSerializationConflict(error)) return unknown;
      throw error;
    }
  }

  listSelf(userId: string) {
    return this.prisma.payment
      .findMany({ where: { initiatedByUserId: userId }, orderBy: { createdAt: "desc" }, take: 100 })
      .then((items) => items.map((item) => this.serialize(item)));
  }
  listSelfReceipts(userId: string) {
    return this.prisma.paymentReceipt
      .findMany({
        where: { OR: [{ payerUserId: userId }, { merchantProfile: { ownerUserId: userId } }] },
        include: {
          payment: { select: { publicReference: true, type: true, status: true } },
          merchantProfile: { select: { publicReference: true, tradeName: true } },
          payer: { select: { profile: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { issuedAt: "desc" },
        take: 100,
      })
      .then((receipts) => receipts.map((receipt) => serializePaymentReceipt(receipt)));
  }
  async getSelfReceipt(receiptId: string, userId: string) {
    const receipt = await this.prisma.paymentReceipt.findFirst({
      where: {
        id: receiptId,
        OR: [{ payerUserId: userId }, { merchantProfile: { ownerUserId: userId } }],
      },
      include: {
        payment: { select: { publicReference: true, type: true, status: true } },
        merchantProfile: { select: { publicReference: true, tradeName: true } },
        payer: { select: { profile: { select: { firstName: true, lastName: true } } } },
      },
    });
    if (receipt === null) throw new NotFoundException("Payment receipt not found");
    return serializePaymentReceipt(receipt);
  }
  async verifyReceipt(verificationCode: string) {
    if (!isPaymentReceiptVerificationCode(verificationCode))
      throw new NotFoundException("Payment receipt not found");
    const receipt = await this.prisma.paymentReceipt.findUnique({
      where: { verificationCode },
      include: {
        payment: { select: { publicReference: true, type: true, status: true } },
        merchantProfile: { select: { publicReference: true, tradeName: true } },
        payer: { select: { profile: { select: { firstName: true, lastName: true } } } },
      },
    });
    if (receipt === null) throw new NotFoundException("Payment receipt not found");
    return { verification: "VALID", receipt: serializePaymentReceipt(receipt) };
  }
  listAll() {
    return this.prisma.payment
      .findMany({ orderBy: { createdAt: "desc" }, take: 100 })
      .then((items) => items.map((item) => this.serialize(item)));
  }
  listAudit() {
    return this.prisma.paymentAudit.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }
  async getSelf(id: string, userId: string) {
    const item = await this.prisma.payment.findFirst({ where: { id, initiatedByUserId: userId } });
    if (item === null) throw new NotFoundException("Payment not found");
    return this.serialize(item);
  }
  private findIdempotent(environment: string, initiatedByUserId: string, idempotencyKey: string) {
    return this.prisma.payment.findUnique({
      where: {
        environment_initiatedByUserId_idempotencyKey: {
          environment,
          initiatedByUserId,
          idempotencyKey,
        },
      },
    });
  }
  private findQrIdempotent(environment: string, initiatedByUserId: string, idempotencyKey: string) {
    return this.prisma.payment.findUnique({
      where: {
        environment_initiatedByUserId_idempotencyKey: {
          environment,
          initiatedByUserId,
          idempotencyKey,
        },
      },
      include: { receipt: { select: { id: true, publicReference: true } } },
    });
  }
  private resolveIdempotent<
    T extends {
      requestHash: string;
      amount: bigint;
      feeAmount: bigint;
      initiatedByUserId: string;
    },
  >(payment: T, hash: string, userId: string) {
    if (payment.initiatedByUserId !== userId) throw new NotFoundException("Payment not found");
    if (payment.requestHash !== hash)
      throw new ConflictException("Idempotency key was already used with another request");
    return this.serialize(payment);
  }
  private resolveQrIdempotent<
    T extends {
      requestHash: string;
      amount: bigint;
      feeAmount: bigint;
      initiatedByUserId: string;
      receipt: { id: string; publicReference: string } | null;
    },
  >(payment: T, hash: string, userId: string) {
    if (payment.initiatedByUserId !== userId) throw new NotFoundException("Payment not found");
    if (payment.requestHash !== hash)
      throw new ConflictException("Idempotency key was already used with another request");
    if (payment.receipt === null) throw new ConflictException("QR payment receipt is unavailable");
    const { receipt, ...details } = payment;
    return {
      ...this.serialize(details),
      receiptId: receipt.id,
      receiptReference: receipt.publicReference,
    };
  }
  private serialize<T extends { amount: bigint; feeAmount: bigint }>(payment: T) {
    return {
      ...payment,
      amount: payment.amount.toString(),
      feeAmount: payment.feeAmount.toString(),
    };
  }
}
