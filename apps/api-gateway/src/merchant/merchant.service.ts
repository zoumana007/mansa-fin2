import { randomBytes, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Environment } from "../config/environment.js";
import { PrismaService } from "../database/prisma.service.js";
import type {
  CreateDynamicMerchantQrDto,
  CreateMerchantProfileDto,
  ReviewMerchantKybDto,
  UpdateMerchantStatusDto,
} from "./dto/merchant.dto.js";
import { hashMerchantQrNonce, signMerchantQr, verifyMerchantQr } from "./merchant-qr.js";
import { canTransitionMerchant } from "./merchant-policy.js";

@Injectable()
export class MerchantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async createDynamicQr(input: CreateDynamicMerchantQrDto, userId: string) {
    const nonce = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + input.expirationSeconds * 1000);
    const { merchant, qr } = await this.prisma.$transaction(async (database) => {
      const merchant = await database.merchantProfile.findUnique({
        where: { ownerUserId: userId },
      });
      if (merchant?.status !== "ACTIVE" || merchant.kybStatus !== "APPROVED")
        throw new BadRequestException("Active Merchant with approved KYB is required");
      const qr = await database.merchantQrCode.create({
        data: {
          publicReference: `mqr_${randomUUID().replaceAll("-", "")}`,
          merchantProfileId: merchant.id,
          amount: BigInt(input.amount),
          currencyCode: merchant.currencyCode,
          countryCode: merchant.countryCode,
          environment: merchant.environment,
          transactionReference: input.transactionReference,
          nonceHash: hashMerchantQrNonce(nonce),
          expiresAt,
        },
      });
      await database.merchantAudit.create({
        data: {
          merchantProfileId: merchant.id,
          actorUserId: userId,
          action: "merchant.qr.dynamic.create",
          newValue: {
            qrReference: qr.publicReference,
            transactionReference: qr.transactionReference,
            amount: qr.amount.toString(),
            currencyCode: qr.currencyCode,
            expiresAt: qr.expiresAt.toISOString(),
          },
        },
      });
      return { merchant, qr };
    });
    const payload = {
      version: 1 as const,
      qrReference: qr.publicReference,
      merchantReference: merchant.publicReference,
      transactionReference: qr.transactionReference,
      amount: qr.amount.toString(),
      currencyCode: qr.currencyCode,
      countryCode: qr.countryCode,
      environment: qr.environment,
      expiresAt: qr.expiresAt.toISOString(),
      nonce,
    };
    return {
      qrReference: qr.publicReference,
      qrPayload: signMerchantQr(payload, this.config.get("TOKEN_HASH_SECRET", { infer: true })),
      expiresAt: qr.expiresAt,
    };
  }

  async resolveQr(token: string) {
    const payload = verifyMerchantQr(token, this.config.get("TOKEN_HASH_SECRET", { infer: true }));
    if (payload === null) throw new BadRequestException("Invalid merchant QR");
    const qr = await this.prisma.merchantQrCode.findUnique({
      where: { publicReference: payload.qrReference },
      include: { merchantProfile: true },
    });
    if (qr?.status === "ACTIVE" && qr.expiresAt <= new Date())
      await this.expireDueQrCodes(qr.merchantProfileId);
    if (
      qr?.status !== "ACTIVE" ||
      qr.expiresAt <= new Date() ||
      qr.merchantProfile.status !== "ACTIVE" ||
      qr.merchantProfile.kybStatus !== "APPROVED" ||
      qr.nonceHash !== hashMerchantQrNonce(payload.nonce) ||
      qr.amount.toString() !== payload.amount ||
      qr.transactionReference !== payload.transactionReference ||
      qr.merchantProfile.publicReference !== payload.merchantReference
    )
      throw new BadRequestException("Invalid or expired merchant QR");
    return {
      qrReference: qr.publicReference,
      merchant: {
        reference: qr.merchantProfile.publicReference,
        tradeName: qr.merchantProfile.tradeName,
        categoryCode: qr.merchantProfile.categoryCode,
      },
      amount: qr.amount.toString(),
      currencyCode: qr.currencyCode,
      transactionReference: qr.transactionReference,
      expiresAt: qr.expiresAt,
    };
  }

  async listSelfQr(userId: string) {
    const merchant = await this.prisma.merchantProfile.findUnique({
      where: { ownerUserId: userId },
      select: { id: true },
    });
    if (merchant === null) throw new NotFoundException("Merchant profile not found");
    await this.expireDueQrCodes(merchant.id);
    const qrCodes = await this.prisma.merchantQrCode.findMany({
      where: { merchantProfileId: merchant.id },
      select: {
        id: true,
        publicReference: true,
        status: true,
        amount: true,
        currencyCode: true,
        countryCode: true,
        environment: true,
        transactionReference: true,
        expiresAt: true,
        consumedAt: true,
        cancelledAt: true,
        createdAt: true,
        payment: { select: { publicReference: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return qrCodes.map((qr) => this.serializeQr(qr));
  }

  async cancelSelfQr(qrId: string, reason: string, userId: string) {
    const merchant = await this.prisma.merchantProfile.findUnique({
      where: { ownerUserId: userId },
      select: { id: true },
    });
    if (merchant === null) throw new NotFoundException("Merchant profile not found");
    await this.expireDueQrCodes(merchant.id);
    return this.prisma.$transaction(async (database) => {
      const current = await database.merchantQrCode.findFirst({
        where: { id: qrId, merchantProfileId: merchant.id },
      });
      if (current === null) throw new NotFoundException("Merchant QR not found");
      if (current.status !== "ACTIVE")
        throw new ConflictException("Only an active merchant QR can be cancelled");
      const cancelledAt = new Date();
      const cancelled = await database.merchantQrCode.updateMany({
        where: {
          id: current.id,
          merchantProfileId: merchant.id,
          status: "ACTIVE",
          paymentId: null,
          consumedAt: null,
          cancelledAt: null,
          expiresAt: { gt: cancelledAt },
        },
        data: { status: "CANCELLED", cancelledAt },
      });
      if (cancelled.count !== 1)
        throw new ConflictException("Merchant QR was modified concurrently");
      await database.merchantAudit.create({
        data: {
          merchantProfileId: merchant.id,
          actorUserId: userId,
          action: "merchant.qr.cancel",
          reason,
          previousValue: { status: current.status },
          newValue: {
            status: "CANCELLED",
            qrReference: current.publicReference,
            cancelledAt: cancelledAt.toISOString(),
          },
        },
      });
      const updated = await database.merchantQrCode.findUniqueOrThrow({
        where: { id: current.id },
        select: {
          id: true,
          publicReference: true,
          status: true,
          amount: true,
          currencyCode: true,
          countryCode: true,
          environment: true,
          transactionReference: true,
          expiresAt: true,
          consumedAt: true,
          cancelledAt: true,
          createdAt: true,
          payment: { select: { publicReference: true } },
        },
      });
      return this.serializeQr(updated);
    });
  }

  async createSelf(input: CreateMerchantProfileDto, userId: string) {
    return this.prisma.$transaction(async (database) => {
      const [user, wallet] = await Promise.all([
        database.user.findUnique({ where: { id: userId }, include: { kycProfile: true } }),
        database.wallet.findUnique({ where: { id: input.settlementWalletId } }),
      ]);
      if (user?.status !== "ACTIVE" || user.kycProfile?.status !== "APPROVED")
        throw new BadRequestException("An active owner with approved KYC is required");
      if (wallet?.ownerUserId !== userId || wallet.status !== "ACTIVE")
        throw new BadRequestException("Settlement wallet must be active and owned by the merchant");
      if (
        wallet.countryCode !== input.countryCode ||
        wallet.currencyCode !== input.currencyCode ||
        wallet.environment !== input.environment
      )
        throw new BadRequestException("Settlement wallet context does not match merchant");
      const merchant = await database.merchantProfile.create({
        data: {
          settlementWalletId: input.settlementWalletId,
          tradeName: input.tradeName,
          legalName: input.legalName,
          categoryCode: input.categoryCode,
          countryCode: input.countryCode,
          currencyCode: input.currencyCode,
          environment: input.environment,
          ownerUserId: userId,
          publicReference: `mrc_${randomUUID().replaceAll("-", "")}`,
        },
      });
      await database.merchantAudit.create({
        data: {
          merchantProfileId: merchant.id,
          actorUserId: userId,
          action: "merchant.profile.create",
          newValue: { status: merchant.status, kybStatus: merchant.kybStatus },
        },
      });
      return merchant;
    });
  }

  getSelf(userId: string) {
    return this.prisma.merchantProfile
      .findUnique({ where: { ownerUserId: userId } })
      .then((value) => {
        if (value === null) throw new NotFoundException("Merchant profile not found");
        return value;
      });
  }
  getIdentity(publicReference: string) {
    return this.prisma.merchantProfile
      .findUnique({
        where: { publicReference },
        select: {
          publicReference: true,
          tradeName: true,
          categoryCode: true,
          countryCode: true,
          currencyCode: true,
          status: true,
          kybStatus: true,
        },
      })
      .then((value) => {
        if (value === null) throw new NotFoundException("Merchant not found");
        return value;
      });
  }
  list() {
    return this.prisma.merchantProfile.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }
  listAudit() {
    return this.prisma.merchantAudit.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }

  async reviewKyb(id: string, input: ReviewMerchantKybDto, actorUserId: string) {
    return this.prisma.$transaction(async (database) => {
      const current = await database.merchantProfile.findUnique({ where: { id } });
      if (current === null) throw new NotFoundException("Merchant profile not found");
      const updated = await database.merchantProfile.updateMany({
        where: { id, version: input.expectedVersion },
        data: { kybStatus: input.kybStatus, version: { increment: 1 } },
      });
      if (updated.count !== 1)
        throw new ConflictException("Merchant profile was modified concurrently");
      await database.merchantAudit.create({
        data: {
          merchantProfileId: id,
          actorUserId,
          action: "merchant.kyb.review",
          reason: input.reason,
          previousValue: { kybStatus: current.kybStatus },
          newValue: { kybStatus: input.kybStatus },
        },
      });
      return database.merchantProfile.findUniqueOrThrow({ where: { id } });
    });
  }

  async updateStatus(id: string, input: UpdateMerchantStatusDto, actorUserId: string) {
    return this.prisma.$transaction(async (database) => {
      const current = await database.merchantProfile.findUnique({ where: { id } });
      if (current === null) throw new NotFoundException("Merchant profile not found");
      if (!canTransitionMerchant(current.status, input.status))
        throw new BadRequestException("Merchant status transition is not allowed");
      if (input.status === "ACTIVE" && current.kybStatus !== "APPROVED")
        throw new BadRequestException("Approved KYB is required for activation");
      const now = new Date();
      const updated = await database.merchantProfile.updateMany({
        where: { id, version: input.expectedVersion },
        data: {
          status: input.status,
          statusReason: input.reason,
          version: { increment: 1 },
          ...(input.status === "ACTIVE" ? { activatedAt: now } : {}),
          ...(input.status === "SUSPENDED" ? { suspendedAt: now } : {}),
          ...(input.status === "CLOSED" ? { closedAt: now } : {}),
        },
      });
      if (updated.count !== 1)
        throw new ConflictException("Merchant profile was modified concurrently");
      await database.merchantAudit.create({
        data: {
          merchantProfileId: id,
          actorUserId,
          action: "merchant.status.update",
          reason: input.reason,
          previousValue: { status: current.status },
          newValue: { status: input.status },
        },
      });
      return database.merchantProfile.findUniqueOrThrow({ where: { id } });
    });
  }

  private expireDueQrCodes(merchantProfileId: string) {
    return this.prisma.$transaction(async (database) => {
      const expired = await database.merchantQrCode.findMany({
        where: { merchantProfileId, status: "ACTIVE", expiresAt: { lte: new Date() } },
        select: { id: true, publicReference: true },
        take: 100,
      });
      if (expired.length === 0) return { count: 0 };
      let count = 0;
      for (const qr of expired) {
        const result = await database.merchantQrCode.updateMany({
          where: { id: qr.id, status: "ACTIVE", paymentId: null, consumedAt: null },
          data: { status: "EXPIRED" },
        });
        if (result.count !== 1) continue;
        count += 1;
        await database.merchantAudit.create({
          data: {
            merchantProfileId,
            action: "merchant.qr.expire",
            previousValue: { status: "ACTIVE" },
            newValue: { status: "EXPIRED", qrReference: qr.publicReference },
          },
        });
      }
      return { count };
    });
  }

  private serializeQr<
    T extends {
      amount: bigint;
      payment: { publicReference: string } | null;
    },
  >(qr: T) {
    const { payment, ...details } = qr;
    return {
      ...details,
      amount: qr.amount.toString(),
      paymentReference: payment?.publicReference ?? null,
    };
  }
}
