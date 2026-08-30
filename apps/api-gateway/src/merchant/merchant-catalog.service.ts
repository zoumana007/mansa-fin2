import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { CreateCatalogItemDto } from "./dto/catalog.dto.js";

@Injectable()
export class MerchantCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const items = await this.prisma.catalogItem.findMany({
      where: { merchantProfileId: merchant.id },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    return items.map((item) => this.serialize(item));
  }

  async create(input: CreateCatalogItemDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    if (input.currencyCode !== merchant.currencyCode)
      throw new BadRequestException("Catalog currency must match the merchant currency");
    try {
      return await this.prisma.$transaction(async (database) => {
        const item = await database.catalogItem.create({
          data: {
            publicReference: `cat_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            type: input.type,
            name: input.name.trim(),
            description: input.description?.trim() ?? null,
            sku: input.sku ?? null,
            barcode: input.barcode ?? null,
            priceAmount: BigInt(input.priceAmount),
            currencyCode: input.currencyCode,
            unit: input.unit.trim(),
          },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.catalog.item.create",
            newValue: {
              catalogItemReference: item.publicReference,
              type: item.type,
              status: item.status,
              sku: item.sku,
              priceAmount: item.priceAmount.toString(),
              currencyCode: item.currencyCode,
            },
          },
        });
        return this.serialize(item);
      });
    } catch (error) {
      if (this.isPrismaCode(error, "P2002"))
        throw new ConflictException("SKU or barcode already exists in this merchant catalog");
      throw error;
    }
  }

  private async requireMerchant(userId: string) {
    const merchant = await this.prisma.merchantProfile.findUnique({
      where: { ownerUserId: userId },
      select: { id: true, status: true, kybStatus: true, currencyCode: true },
    });
    if (merchant === null) throw new NotFoundException("Merchant profile not found");
    if (merchant.status !== "ACTIVE" || merchant.kybStatus !== "APPROVED")
      throw new BadRequestException("Active Merchant with approved KYB is required");
    return merchant;
  }

  private serialize(item: {
    id: string;
    publicReference: string;
    type: string;
    status: string;
    name: string;
    description: string | null;
    sku: string | null;
    barcode: string | null;
    priceAmount: bigint;
    currencyCode: string;
    unit: string;
    version: number;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return { ...item, priceAmount: item.priceAmount.toString() };
  }

  private isPrismaCode(error: unknown, code: string): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
  }
}
