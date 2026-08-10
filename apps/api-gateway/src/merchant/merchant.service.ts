import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type {
  CreateMerchantProfileDto,
  ReviewMerchantKybDto,
  UpdateMerchantStatusDto,
} from "./dto/merchant.dto.js";
import { canTransitionMerchant } from "./merchant-policy.js";

@Injectable()
export class MerchantService {
  constructor(private readonly prisma: PrismaService) {}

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
}
