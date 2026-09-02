import { createHash, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { CreateMerchantOrderDto } from "./dto/order.dto.js";

@Injectable()
export class MerchantOrderService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const orders = await this.prisma.merchantOrder.findMany({
      where: { merchantProfileId: merchant.id },
      include: { lines: { orderBy: { createdAt: "asc" } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    return orders.map((order) => this.serialize(order));
  }

  async get(id: string, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const order = await this.prisma.merchantOrder.findFirst({
      where: { id, merchantProfileId: merchant.id },
      include: { lines: { orderBy: { createdAt: "asc" } } },
    });
    if (order === null) throw new NotFoundException("Merchant order not found");
    return this.serialize(order);
  }

  async create(input: CreateMerchantOrderDto, key: string | undefined, userId: string) {
    const merchant = await this.requireMerchant(userId);
    if (key === undefined || !/^[A-Za-z0-9._:-]{16,200}$/.test(key))
      throw new BadRequestException("A valid Idempotency-Key header is required");
    const lines = input.lines.map((line) => ({
      catalogItemId: line.catalogItemId,
      catalogVariantId: line.catalogVariantId ?? null,
      quantity: line.quantity,
      lineKey:
        line.catalogVariantId === undefined
          ? `item:${line.catalogItemId}`
          : `variant:${line.catalogVariantId}`,
    }));
    if (new Set(lines.map(({ lineKey }) => lineKey)).size !== lines.length)
      throw new BadRequestException("An order cannot contain duplicate catalog lines");
    const idempotencyKeyHash = this.hash(`${merchant.id}:${key}`);
    const requestHash = this.hash(
      JSON.stringify({
        channel: input.channel,
        fulfillmentMode: input.fulfillmentMode,
        locationId: input.locationId ?? null,
        customerId: input.customerId ?? null,
        promisedAt: input.promisedAt ?? null,
        note: input.note?.trim() ?? null,
        lines,
      }),
    );
    const replay = await this.prisma.merchantOrder.findFirst({
      where: { merchantProfileId: merchant.id, idempotencyKeyHash },
      include: { lines: true },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return this.serialize(replay);
    }
    try {
      return await this.prisma.$transaction(async (database) => {
        if (input.locationId !== undefined) {
          const location = await database.inventoryLocation.findFirst({
            where: { id: input.locationId, merchantProfileId: merchant.id, status: "ACTIVE" },
          });
          if (location === null) throw new NotFoundException("Active merchant location not found");
        }
        const snapshots = [];
        let subtotalAmount = 0n;
        for (const line of lines) {
          const item = await database.catalogItem.findFirst({
            where: { id: line.catalogItemId, merchantProfileId: merchant.id, status: "ACTIVE" },
          });
          if (item?.currencyCode !== merchant.currencyCode)
            throw new NotFoundException("Active catalog item not found");
          let nameSnapshot = item.name;
          let unitPriceAmount = item.priceAmount;
          if (line.catalogVariantId !== null) {
            const variant = await database.catalogItemVariant.findFirst({
              where: {
                id: line.catalogVariantId,
                catalogItemId: item.id,
                merchantProfileId: merchant.id,
                status: "ACTIVE",
              },
            });
            if (variant?.currencyCode !== merchant.currencyCode)
              throw new NotFoundException("Active catalog variant not found");
            nameSnapshot = `${item.name} · ${variant.name}`;
            unitPriceAmount = variant.priceAmount;
          }
          const quantity = BigInt(line.quantity);
          const lineTotalAmount = quantity * unitPriceAmount;
          subtotalAmount += lineTotalAmount;
          snapshots.push({
            merchantProfileId: merchant.id,
            catalogItemId: item.id,
            catalogVariantId: line.catalogVariantId,
            lineKey: line.lineKey,
            nameSnapshot,
            quantity,
            unitPriceAmount,
            lineTotalAmount,
          });
        }
        const order = await database.merchantOrder.create({
          data: {
            publicReference: `ord_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            organizationId: merchant.organization.id,
            ...(input.locationId === undefined ? {} : { locationId: input.locationId }),
            ...(input.customerId === undefined ? {} : { customerId: input.customerId }),
            idempotencyKeyHash,
            requestHash,
            type: this.legacyType(input.channel, input.fulfillmentMode),
            channel: input.channel,
            fulfillmentMode: input.fulfillmentMode,
            environment: merchant.environment,
            currencyCode: merchant.currencyCode,
            subtotalAmount,
            totalAmount: subtotalAmount,
            ...(input.note === undefined ? {} : { note: input.note.trim() }),
            ...(input.promisedAt === undefined ? {} : { promisedAt: new Date(input.promisedAt) }),
            createdByUserId: userId,
            lines: { create: snapshots },
          },
          include: { lines: true },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.order.create",
            newValue: {
              orderReference: order.publicReference,
              channel: order.channel,
              fulfillmentMode: order.fulfillmentMode,
              status: order.status,
              paymentStatus: order.paymentStatus,
              fulfillmentStatus: order.fulfillmentStatus,
              totalAmount: order.totalAmount.toString(),
              currencyCode: order.currencyCode,
              lineCount: order.lines.length,
            },
          },
        });
        return this.serialize(order);
      });
    } catch (error) {
      if (!this.isPrismaCode(error, "P2002")) throw error;
      const concurrent = await this.prisma.merchantOrder.findFirst({
        where: { merchantProfileId: merchant.id, idempotencyKeyHash },
        include: { lines: true },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return this.serialize(concurrent);
    }
  }

  private serialize(value: unknown): unknown {
    if (typeof value === "bigint") return value.toString();
    if (Array.isArray(value)) return value.map((entry: unknown) => this.serialize(entry));
    if (typeof value === "object" && value !== null)
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, this.serialize(entry)]),
      );
    return value;
  }
  private hash(value: string) {
    return createHash("sha256").update(value).digest("hex");
  }
  private isPrismaCode(error: unknown, code: string) {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
  }
  private legacyType(
    channel: CreateMerchantOrderDto["channel"],
    mode: CreateMerchantOrderDto["fulfillmentMode"],
  ) {
    if (mode === "MERCHANT_DELIVERY" || mode === "PARTNER_DELIVERY") return "DELIVERY" as const;
    if (mode === "CLICK_AND_COLLECT" || mode === "CURBSIDE_PICKUP") return "TAKEAWAY" as const;
    if (channel === "POS") return "COUNTER" as const;
    if (channel === "PUBLIC_SERVICE") return "INSTITUTIONAL" as const;
    if (channel === "CLIENT_APP" || channel === "PUBLIC_WEB") return "ONLINE" as const;
    return "ON_SITE" as const;
  }
  private async requireMerchant(userId: string) {
    const merchant = await this.prisma.merchantProfile.findUnique({
      where: { ownerUserId: userId },
      select: {
        id: true,
        status: true,
        kybStatus: true,
        currencyCode: true,
        environment: true,
        organization: { select: { id: true, status: true } },
      },
    });
    if (merchant === null) throw new NotFoundException("Merchant profile not found");
    if (merchant.status !== "ACTIVE" || merchant.kybStatus !== "APPROVED")
      throw new BadRequestException("Active Merchant with approved KYB is required");
    const organization = merchant.organization;
    if (organization?.status !== "ACTIVE")
      throw new BadRequestException("Active merchant organization is required");
    return { ...merchant, organization };
  }
}
