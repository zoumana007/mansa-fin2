import { createHash, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type {
  CreateInventoryLocationDto,
  CreateInventoryCountDto,
  CreateInventoryMovementDto,
  RecordInventoryCountLineDto,
  TransitionInventoryCountDto,
  UpdateInventoryThresholdsDto,
} from "./dto/inventory.dto.js";

@Injectable()
export class MerchantInventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listLocations(userId: string) {
    const merchant = await this.requireMerchant(userId);
    return this.prisma.inventoryLocation.findMany({
      where: { merchantProfileId: merchant.id },
      orderBy: [{ status: "asc" }, { name: "asc" }],
      take: 200,
    });
  }

  async createLocation(input: CreateInventoryLocationDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    try {
      return await this.prisma.$transaction(async (database) => {
        const location = await database.inventoryLocation.create({
          data: {
            publicReference: `loc_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            type: input.type,
            name: input.name.trim(),
            code: input.code.toUpperCase(),
          },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.inventory.location.create",
            newValue: {
              locationReference: location.publicReference,
              type: location.type,
              code: location.code,
            },
          },
        });
        return location;
      });
    } catch (error) {
      if (this.isPrismaCode(error, "P2002"))
        throw new ConflictException("Inventory location code already exists");
      throw error;
    }
  }

  async listBalances(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const balances = await this.prisma.inventoryBalance.findMany({
      where: { merchantProfileId: merchant.id },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 200,
    });
    return balances.map((balance) => this.serializeBalance(balance));
  }

  async updateThresholds(balanceId: string, input: UpdateInventoryThresholdsDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    if (input.minimumQuantity === undefined && input.maximumQuantity === undefined)
      throw new BadRequestException("At least one inventory threshold must be changed");
    const minimum =
      input.minimumQuantity === undefined
        ? undefined
        : input.minimumQuantity === null
          ? null
          : BigInt(input.minimumQuantity);
    const maximum =
      input.maximumQuantity === undefined
        ? undefined
        : input.maximumQuantity === null
          ? null
          : BigInt(input.maximumQuantity);
    return this.prisma.$transaction(async (database) => {
      const current = await database.inventoryBalance.findFirst({
        where: { id: balanceId, merchantProfileId: merchant.id },
      });
      if (current === null) throw new NotFoundException("Inventory balance not found");
      if (current.version !== input.expectedVersion)
        throw new ConflictException("Inventory balance was modified by another request");
      const nextMinimum = minimum === undefined ? current.minimumQuantity : minimum;
      const nextMaximum = maximum === undefined ? current.maximumQuantity : maximum;
      if (nextMinimum !== null && nextMaximum !== null && nextMinimum > nextMaximum)
        throw new BadRequestException("Minimum inventory threshold cannot exceed maximum");
      const changed = await database.inventoryBalance.updateMany({
        where: { id: balanceId, merchantProfileId: merchant.id, version: input.expectedVersion },
        data: {
          ...(minimum === undefined ? {} : { minimumQuantity: minimum }),
          ...(maximum === undefined ? {} : { maximumQuantity: maximum }),
          version: { increment: 1 },
        },
      });
      if (changed.count !== 1)
        throw new ConflictException("Inventory balance was modified by another request");
      const updated = await database.inventoryBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });
      await database.merchantAudit.create({
        data: {
          merchantProfileId: merchant.id,
          actorUserId: userId,
          action: "merchant.inventory.thresholds.update",
          previousValue: {
            balanceId: current.id,
            minimumQuantity: current.minimumQuantity?.toString() ?? null,
            maximumQuantity: current.maximumQuantity?.toString() ?? null,
            version: current.version,
          },
          newValue: {
            balanceId: updated.id,
            minimumQuantity: updated.minimumQuantity?.toString() ?? null,
            maximumQuantity: updated.maximumQuantity?.toString() ?? null,
            version: updated.version,
          },
        },
      });
      return this.serializeBalance(updated);
    });
  }

  async listAlerts(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const balances = await this.prisma.inventoryBalance.findMany({
      where: { merchantProfileId: merchant.id },
      include: {
        location: { select: { publicReference: true, name: true, code: true } },
        catalogItem: { select: { publicReference: true, name: true, sku: true } },
        catalogVariant: { select: { publicReference: true, name: true, sku: true } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 500,
    });
    return balances.flatMap((balance) => {
      const type =
        balance.availableQuantity === 0n
          ? "OUT_OF_STOCK"
          : balance.minimumQuantity !== null && balance.availableQuantity <= balance.minimumQuantity
            ? "LOW_STOCK"
            : balance.maximumQuantity !== null &&
                balance.availableQuantity > balance.maximumQuantity
              ? "OVERSTOCK"
              : null;
      if (type === null) return [];
      return [
        {
          type,
          balanceId: balance.id,
          balanceVersion: balance.version,
          availableQuantity: balance.availableQuantity.toString(),
          minimumQuantity: balance.minimumQuantity?.toString() ?? null,
          maximumQuantity: balance.maximumQuantity?.toString() ?? null,
          location: balance.location,
          catalogItem: balance.catalogItem,
          catalogVariant: balance.catalogVariant,
          detectedAt: balance.updatedAt,
        },
      ];
    });
  }

  async listCounts(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const counts = await this.prisma.inventoryCountSession.findMany({
      where: { merchantProfileId: merchant.id },
      include: { lines: { orderBy: { createdAt: "asc" }, take: 500 } },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    return counts.map((count) => this.serializeBigInts(count));
  }

  async createCount(input: CreateInventoryCountDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    return this.prisma.$transaction(async (database) => {
      const location = await database.inventoryLocation.findFirst({
        where: { id: input.locationId, merchantProfileId: merchant.id, status: "ACTIVE" },
      });
      if (location === null) throw new NotFoundException("Active inventory location not found");
      const balances = await database.inventoryBalance.findMany({
        where: { merchantProfileId: merchant.id, locationId: location.id },
        orderBy: { id: "asc" },
        take: 500,
      });
      if (balances.length === 0)
        throw new BadRequestException("Inventory count requires at least one stock balance");
      const count = await database.inventoryCountSession.create({
        data: {
          publicReference: `cnt_${randomUUID().replaceAll("-", "")}`,
          merchantProfileId: merchant.id,
          locationId: location.id,
          status: "COUNTING",
          label: input.label.trim(),
          createdByUserId: userId,
          lines: {
            create: balances.map((balance) => ({
              merchantProfileId: merchant.id,
              inventoryBalanceId: balance.id,
              expectedQuantity: balance.availableQuantity,
            })),
          },
        },
        include: { lines: true },
      });
      await database.merchantAudit.create({
        data: {
          merchantProfileId: merchant.id,
          actorUserId: userId,
          action: "merchant.inventory.count.create",
          newValue: {
            countReference: count.publicReference,
            locationReference: location.publicReference,
            lineCount: balances.length,
          },
        },
      });
      return this.serializeBigInts(count);
    });
  }

  async recordCountLine(
    countId: string,
    lineId: string,
    input: RecordInventoryCountLineDto,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    const counted = BigInt(input.countedQuantity);
    return this.prisma.$transaction(async (database) => {
      const line = await database.inventoryCountLine.findFirst({
        where: { id: lineId, sessionId: countId, merchantProfileId: merchant.id },
        include: { session: true },
      });
      if (line === null) throw new NotFoundException("Inventory count line not found");
      if (line.session.status !== "COUNTING")
        throw new ConflictException("Inventory count is not open for counting");
      if (line.version !== input.expectedVersion)
        throw new ConflictException("Inventory count line was modified");
      const variance = counted - line.expectedQuantity;
      if (variance !== 0n && input.reason === undefined)
        throw new BadRequestException("A variance requires a reason");
      const changed = await database.inventoryCountLine.updateMany({
        where: { id: line.id, merchantProfileId: merchant.id, version: line.version },
        data: {
          countedQuantity: counted,
          varianceQuantity: variance,
          reason: input.reason?.trim() ?? null,
          countedByUserId: userId,
          countedAt: new Date(),
          version: { increment: 1 },
        },
      });
      if (changed.count !== 1) throw new ConflictException("Inventory count line was modified");
      return this.serializeBigInts(
        await database.inventoryCountLine.findUniqueOrThrow({ where: { id: line.id } }),
      );
    });
  }

  async reviewCount(countId: string, input: TransitionInventoryCountDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    return this.prisma.$transaction(async (database) => {
      const count = await database.inventoryCountSession.findFirst({
        where: { id: countId, merchantProfileId: merchant.id },
        include: { lines: true },
      });
      if (count === null) throw new NotFoundException("Inventory count not found");
      if (count.status !== "COUNTING" || count.version !== input.expectedVersion)
        throw new ConflictException("Inventory count cannot enter review");
      if (count.lines.some((line) => line.countedQuantity === null))
        throw new BadRequestException("Every inventory count line must be counted");
      return this.serializeBigInts(
        await database.inventoryCountSession.update({
          where: { id: count.id },
          data: { status: "REVIEW", version: { increment: 1 } },
          include: { lines: true },
        }),
      );
    });
  }

  async validateCount(countId: string, input: TransitionInventoryCountDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    if (input.reason === undefined)
      throw new BadRequestException("Inventory validation requires a reason");
    const validationReason = input.reason.trim();
    return this.prisma.$transaction(
      async (database) => {
        const count = await database.inventoryCountSession.findFirst({
          where: { id: countId, merchantProfileId: merchant.id },
          include: { lines: true },
        });
        if (count === null) throw new NotFoundException("Inventory count not found");
        if (count.status !== "REVIEW" || count.version !== input.expectedVersion)
          throw new ConflictException("Inventory count cannot be validated");
        for (const line of count.lines) {
          if (line.countedQuantity === null)
            throw new BadRequestException("Every inventory count line must be counted");
          const balance = await database.inventoryBalance.findFirst({
            where: {
              id: line.inventoryBalanceId,
              merchantProfileId: merchant.id,
              locationId: count.locationId,
            },
          });
          if (balance === null) throw new ConflictException("Inventory balance no longer exists");
          const delta = line.countedQuantity - balance.availableQuantity;
          if (delta === 0n) continue;
          const changed = await database.inventoryBalance.updateMany({
            where: { id: balance.id, merchantProfileId: merchant.id, version: balance.version },
            data: { availableQuantity: line.countedQuantity, version: { increment: 1 } },
          });
          if (changed.count !== 1)
            throw new ConflictException("Inventory balance was modified during validation");
          const idempotencyKeyHash = this.hash(`${merchant.id}:count:${count.id}:line:${line.id}`);
          await database.inventoryMovement.create({
            data: {
              publicReference: `mov_${randomUUID().replaceAll("-", "")}`,
              merchantProfileId: merchant.id,
              idempotencyKeyHash,
              requestHash: this.hash(`${line.countedQuantity.toString()}:${validationReason}`),
              inventoryBalanceId: balance.id,
              locationId: count.locationId,
              catalogItemId: balance.catalogItemId,
              catalogVariantId: balance.catalogVariantId,
              type: "INVENTORY",
              bucket: "AVAILABLE",
              quantityDelta: delta,
              quantityAfter: line.countedQuantity,
              reason: validationReason,
              actorUserId: userId,
            },
          });
        }
        const validated = await database.inventoryCountSession.update({
          where: { id: count.id },
          data: {
            status: "VALIDATED",
            validatedByUserId: userId,
            validationReason,
            validatedAt: new Date(),
            version: { increment: 1 },
          },
          include: { lines: true },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.inventory.count.validate",
            newValue: {
              countReference: count.publicReference,
              adjustedLines: count.lines.filter((line) => line.varianceQuantity !== 0n).length,
            },
          },
        });
        return this.serializeBigInts(validated);
      },
      { isolationLevel: "Serializable" },
    );
  }

  async listMovements(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const movements = await this.prisma.inventoryMovement.findMany({
      where: { merchantProfileId: merchant.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 200,
    });
    return movements.map((movement) => this.serializeMovement(movement));
  }

  async recordMovement(
    input: CreateInventoryMovementDto,
    idempotencyKey: string | undefined,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    if (idempotencyKey === undefined || !/^[A-Za-z0-9._:-]{16,200}$/.test(idempotencyKey))
      throw new BadRequestException("A valid Idempotency-Key header is required");
    const idempotencyKeyHash = this.hash(`${merchant.id}:${idempotencyKey}`);
    const requestHash = this.hash(
      JSON.stringify({
        locationId: input.locationId,
        catalogItemId: input.catalogItemId,
        catalogVariantId: input.catalogVariantId ?? null,
        type: input.type,
        bucket: input.bucket,
        quantityDelta: input.quantityDelta,
        reason: input.reason?.trim() ?? null,
        lotReference: input.lotReference?.trim() ?? null,
        expiresAt: input.expiresAt ?? null,
      }),
    );
    const replay = await this.prisma.inventoryMovement.findFirst({
      where: { merchantProfileId: merchant.id, idempotencyKeyHash },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return this.serializeMovement(replay);
    }
    const delta = BigInt(input.quantityDelta);
    const justificationRequired = [
      "CORRECTION",
      "LOSS",
      "THEFT",
      "BREAKAGE",
      "EXPIRATION",
      "INVENTORY",
    ].includes(input.type);
    if (justificationRequired && (input.reason === undefined || input.reason.trim().length < 2))
      throw new BadRequestException("This inventory movement requires a reason");
    const positiveTypes = ["ENTRY", "RETURN", "PRODUCTION", "SUPPLIER_RECEIPT"];
    const negativeTypes = ["SALE", "LOSS", "THEFT", "BREAKAGE", "EXPIRATION"];
    if (positiveTypes.includes(input.type) && delta < 0n)
      throw new BadRequestException("This inventory movement requires a positive quantity");
    if (negativeTypes.includes(input.type) && delta > 0n)
      throw new BadRequestException("This inventory movement requires a negative quantity");

    try {
      return await this.prisma.$transaction(async (database) => {
        const [location, item] = await Promise.all([
          database.inventoryLocation.findFirst({
            where: { id: input.locationId, merchantProfileId: merchant.id, status: "ACTIVE" },
          }),
          database.catalogItem.findFirst({
            where: {
              id: input.catalogItemId,
              merchantProfileId: merchant.id,
              type: "PRODUCT",
              status: { not: "ARCHIVED" },
            },
          }),
        ]);
        if (location === null) throw new NotFoundException("Active inventory location not found");
        if (item === null) throw new NotFoundException("Stockable catalog product not found");
        if (input.catalogVariantId !== undefined) {
          const variant = await database.catalogItemVariant.findFirst({
            where: {
              id: input.catalogVariantId,
              merchantProfileId: merchant.id,
              catalogItemId: item.id,
              status: { not: "ARCHIVED" },
            },
          });
          if (variant === null) throw new NotFoundException("Stockable catalog variant not found");
        }
        const stockKey =
          input.catalogVariantId === undefined
            ? `item:${item.id}`
            : `variant:${input.catalogVariantId}`;
        await database.inventoryBalance.upsert({
          where: {
            merchantProfileId_locationId_stockKey: {
              merchantProfileId: merchant.id,
              locationId: location.id,
              stockKey,
            },
          },
          create: {
            merchantProfileId: merchant.id,
            locationId: location.id,
            catalogItemId: item.id,
            catalogVariantId: input.catalogVariantId ?? null,
            stockKey,
          },
          update: {},
        });
        const current = await database.inventoryBalance.findUniqueOrThrow({
          where: {
            merchantProfileId_locationId_stockKey: {
              merchantProfileId: merchant.id,
              locationId: location.id,
              stockKey,
            },
          },
        });
        if (input.expectedVersion !== undefined && current.version !== input.expectedVersion)
          throw new ConflictException("Inventory balance was modified by another request");
        const field = this.bucketField(input.bucket);
        const quantityAfter = current[field] + delta;
        if (quantityAfter < 0n)
          throw new BadRequestException("Inventory quantity cannot become negative");
        const changed = await database.inventoryBalance.updateMany({
          where: { id: current.id, merchantProfileId: merchant.id, version: current.version },
          data: { [field]: quantityAfter, version: { increment: 1 } },
        });
        if (changed.count !== 1)
          throw new ConflictException("Inventory balance was modified by another request");
        const movement = await database.inventoryMovement.create({
          data: {
            publicReference: `mov_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            idempotencyKeyHash,
            requestHash,
            inventoryBalanceId: current.id,
            locationId: location.id,
            catalogItemId: item.id,
            catalogVariantId: input.catalogVariantId ?? null,
            type: input.type,
            bucket: input.bucket,
            quantityDelta: delta,
            quantityAfter,
            reason: input.reason?.trim() ?? null,
            lotReference: input.lotReference?.trim() ?? null,
            expiresAt: input.expiresAt === undefined ? null : new Date(input.expiresAt),
            actorUserId: userId,
          },
        });
        await database.merchantAudit.create({
          data: {
            merchantProfileId: merchant.id,
            actorUserId: userId,
            action: "merchant.inventory.movement.create",
            newValue: {
              movementReference: movement.publicReference,
              locationReference: location.publicReference,
              catalogItemReference: item.publicReference,
              type: movement.type,
              bucket: movement.bucket,
              quantityDelta: movement.quantityDelta.toString(),
              quantityAfter: movement.quantityAfter.toString(),
            },
          },
        });
        return this.serializeMovement(movement);
      });
    } catch (error) {
      if (!this.isPrismaCode(error, "P2002")) throw error;
      const concurrentReplay = await this.prisma.inventoryMovement.findFirst({
        where: { merchantProfileId: merchant.id, idempotencyKeyHash },
      });
      if (concurrentReplay === null) throw error;
      if (concurrentReplay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return this.serializeMovement(concurrentReplay);
    }
  }

  private bucketField(bucket: CreateInventoryMovementDto["bucket"]) {
    const fields = {
      AVAILABLE: "availableQuantity",
      RESERVED: "reservedQuantity",
      ON_ORDER: "onOrderQuantity",
      DAMAGED: "damagedQuantity",
      RETURNED: "returnedQuantity",
      IN_TRANSFER: "inTransferQuantity",
    } as const;
    return fields[bucket];
  }

  private serializeBalance(balance: Record<string, unknown>) {
    return Object.fromEntries(
      Object.entries(balance).map(([key, value]) => [
        key,
        typeof value === "bigint" ? value.toString() : value,
      ]),
    );
  }

  private serializeBigInts(value: unknown): unknown {
    if (typeof value === "bigint") return value.toString();
    if (Array.isArray(value)) return value.map((entry: unknown) => this.serializeBigInts(entry));
    if (typeof value === "object" && value !== null)
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, this.serializeBigInts(entry)]),
      );
    return value;
  }

  private serializeMovement<T extends { quantityDelta: bigint; quantityAfter: bigint }>(
    movement: T,
  ) {
    return {
      ...movement,
      idempotencyKeyHash: undefined,
      requestHash: undefined,
      quantityDelta: movement.quantityDelta.toString(),
      quantityAfter: movement.quantityAfter.toString(),
    };
  }

  private hash(value: string) {
    return createHash("sha256").update(value).digest("hex");
  }

  private async requireMerchant(userId: string) {
    const merchant = await this.prisma.merchantProfile.findUnique({
      where: { ownerUserId: userId },
      select: { id: true, status: true, kybStatus: true },
    });
    if (merchant === null) throw new NotFoundException("Merchant profile not found");
    if (merchant.status !== "ACTIVE" || merchant.kybStatus !== "APPROVED")
      throw new BadRequestException("Active Merchant with approved KYB is required");
    return merchant;
  }

  private isPrismaCode(error: unknown, code: string): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
  }
}
