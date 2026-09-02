import { createHash, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type {
  ConsumeOrderStockReservationDto,
  CreateOrderStockReservationDto,
  ExpireOrderStockReservationsDto,
  ReleaseOrderStockReservationDto,
} from "./dto/order.dto.js";

@Injectable()
export class MerchantOrderStockService {
  constructor(private readonly prisma: PrismaService) {}

  async reserve(
    id: string,
    input: CreateOrderStockReservationDto,
    key: string | undefined,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    this.requireKey(key);
    const keyHash = this.hash(`${merchant.id}:${id}:reserve:${key}`);
    const requestHash = this.hash(JSON.stringify(input));
    const replay = await this.prisma.inventoryReservation.findFirst({
      where: { merchantProfileId: merchant.id, idempotencyKeyHash: keyHash },
      include: { lines: true },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key payload conflict");
      return this.serialize(replay);
    }
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const order = await database.merchantOrder.findFirst({
            where: { id, merchantProfileId: merchant.id },
            include: { lines: { include: { catalogItem: true }, orderBy: { id: "asc" } } },
          });
          if (order === null) throw new NotFoundException("Merchant order not found");
          if (
            !["CONFIRMED", "ACCEPTED"].includes(order.status) ||
            order.version !== input.expectedOrderVersion
          )
            throw new ConflictException("Order cannot reserve stock in its current state");
          if (order.locationId === null)
            throw new BadRequestException("A stock location is required");
          const physicalLines = order.lines.filter((line) => line.catalogItem.type === "PRODUCT");
          if (physicalLines.length === 0)
            throw new BadRequestException("Order has no stock-managed line");
          const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
          const reservedLines: {
            inventoryBalanceId: string;
            orderLineId: string;
            quantity: bigint;
          }[] = [];
          for (const line of physicalLines) {
            const balance = await database.inventoryBalance.findFirst({
              where: {
                merchantProfileId: merchant.id,
                locationId: order.locationId,
                catalogItemId: line.catalogItemId,
                catalogVariantId: line.catalogVariantId,
              },
            });
            if (balance === null || balance.availableQuantity < line.quantity)
              throw new ConflictException("Insufficient available stock");
            const changed = await database.inventoryBalance.updateMany({
              where: {
                id: balance.id,
                merchantProfileId: merchant.id,
                version: balance.version,
                availableQuantity: { gte: line.quantity },
              },
              data: {
                availableQuantity: { decrement: line.quantity },
                reservedQuantity: { increment: line.quantity },
                version: { increment: 1 },
              },
            });
            if (changed.count !== 1)
              throw new ConflictException("Stock changed concurrently; retry safely");
            await this.movement(
              database,
              merchant.id,
              balance,
              line.quantity,
              balance.availableQuantity - line.quantity,
              "AVAILABLE",
              "RESERVATION",
              userId,
              keyHash,
              line.id,
              expiresAt,
            );
            await this.movement(
              database,
              merchant.id,
              balance,
              line.quantity,
              balance.reservedQuantity + line.quantity,
              "RESERVED",
              "RESERVATION",
              userId,
              keyHash,
              line.id,
              expiresAt,
            );
            reservedLines.push({
              inventoryBalanceId: balance.id,
              orderLineId: line.id,
              quantity: line.quantity,
            });
          }
          const reservation = await database.inventoryReservation.create({
            data: {
              publicReference: `rsv_${randomUUID().replaceAll("-", "")}`,
              merchantProfileId: merchant.id,
              orderId: order.id,
              locationId: order.locationId,
              idempotencyKeyHash: keyHash,
              requestHash,
              createdByUserId: userId,
              expiresAt,
              lines: {
                create: reservedLines.map((line) => ({ ...line, merchantProfileId: merchant.id })),
              },
            },
            include: { lines: true },
          });
          await this.audit(
            database,
            merchant.id,
            userId,
            "merchant.order.stock.reserve",
            order.publicReference,
            undefined,
          );
          return this.serialize(reservation);
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (this.code(error, "P2034"))
        throw new ConflictException("Stock changed concurrently; retry safely");
      if (!this.code(error, "P2002")) throw error;
      const concurrent = await this.prisma.inventoryReservation.findFirst({
        where: { merchantProfileId: merchant.id, idempotencyKeyHash: keyHash },
        include: { lines: true },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return this.serialize(concurrent);
    }
  }

  async release(
    id: string,
    input: ReleaseOrderStockReservationDto,
    key: string | undefined,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    this.requireKey(key);
    const keyHash = this.hash(`${merchant.id}:${id}:release:${key}`);
    const requestHash = this.hash(
      JSON.stringify({ expectedVersion: input.expectedVersion, reason: input.reason.trim() }),
    );
    return this.prisma
      .$transaction(
        async (database) => {
          const reservation = await database.inventoryReservation.findFirst({
            where: { orderId: id, merchantProfileId: merchant.id },
            include: { lines: { orderBy: { id: "asc" } }, order: true },
          });
          if (reservation === null)
            throw new NotFoundException("Active stock reservation not found");
          if (reservation.releaseKeyHash === keyHash) {
            if (reservation.releaseRequestHash !== requestHash)
              throw new ConflictException("Idempotency key payload conflict");
            return this.serialize(reservation);
          }
          if (reservation.status !== "ACTIVE" || reservation.version !== input.expectedVersion)
            throw new ConflictException("Stock reservation cannot be released");
          const status = new Date() >= reservation.expiresAt ? "EXPIRED" : "RELEASED";
          return this.releaseReservation(
            database,
            reservation,
            merchant.id,
            userId,
            reservation.order.publicReference,
            keyHash,
            requestHash,
            input.reason.trim(),
            status,
          );
        },
        { isolationLevel: "Serializable" },
      )
      .catch((error: unknown) => {
        if (this.code(error, "P2034"))
          throw new ConflictException("Stock changed concurrently; retry safely");
        throw error;
      });
  }

  async expireDue(input: ExpireOrderStockReservationsDto, key: string | undefined, userId: string) {
    const merchant = await this.requireMerchant(userId);
    this.requireKey(key);
    const keyHash = this.hash(`${merchant.id}:expire-due:${key}`);
    const requestHash = this.hash(JSON.stringify({ limit: input.limit }));
    const replay = await this.prisma.inventoryReservationExpiryRun.findFirst({
      where: { merchantProfileId: merchant.id, idempotencyKeyHash: keyHash },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key payload conflict");
      return replay.resultSnapshot;
    }
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const cutoffAt = new Date();
          const due = await database.inventoryReservation.findMany({
            where: {
              merchantProfileId: merchant.id,
              status: "ACTIVE",
              expiresAt: { lte: cutoffAt },
            },
            include: { lines: { orderBy: { id: "asc" } }, order: true },
            orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
            take: input.limit,
          });
          const expiredReferences: string[] = [];
          for (const reservation of due) {
            const expiryKeyHash = this.hash(
              `${merchant.id}:${reservation.id}:expired:${reservation.expiresAt.toISOString()}`,
            );
            const claimed = await database.inventoryReservation.updateMany({
              where: {
                id: reservation.id,
                merchantProfileId: merchant.id,
                status: "ACTIVE",
                version: reservation.version,
                expiresAt: { lte: cutoffAt },
              },
              data: {
                status: "EXPIRED",
                releaseKeyHash: expiryKeyHash,
                releaseRequestHash: this.hash("RESERVATION_TTL_EXPIRED"),
                releasedByUserId: userId,
                releaseReason: "RESERVATION_TTL_EXPIRED",
                releasedAt: cutoffAt,
                version: { increment: 1 },
              },
            });
            if (claimed.count !== 1) continue;
            for (const line of reservation.lines) {
              const balance = await database.inventoryBalance.findFirst({
                where: { id: line.inventoryBalanceId, merchantProfileId: merchant.id },
              });
              if (balance === null || balance.reservedQuantity < line.quantity)
                throw new ConflictException("Reserved stock is inconsistent");
              const changed = await database.inventoryBalance.updateMany({
                where: {
                  id: balance.id,
                  merchantProfileId: merchant.id,
                  version: balance.version,
                  reservedQuantity: { gte: line.quantity },
                },
                data: {
                  reservedQuantity: { decrement: line.quantity },
                  availableQuantity: { increment: line.quantity },
                  version: { increment: 1 },
                },
              });
              if (changed.count !== 1)
                throw new ConflictException("Stock changed concurrently; retry safely");
              await this.movement(
                database,
                merchant.id,
                balance,
                line.quantity,
                balance.reservedQuantity - line.quantity,
                "RESERVED",
                "RELEASE",
                userId,
                expiryKeyHash,
                line.id,
                null,
              );
              await this.movement(
                database,
                merchant.id,
                balance,
                line.quantity,
                balance.availableQuantity + line.quantity,
                "AVAILABLE",
                "RELEASE",
                userId,
                expiryKeyHash,
                line.id,
                null,
              );
            }
            await this.audit(
              database,
              merchant.id,
              userId,
              "merchant.order.stock.expired",
              reservation.order.publicReference,
              "RESERVATION_TTL_EXPIRED",
            );
            expiredReferences.push(reservation.publicReference);
          }
          const hasMore =
            (await database.inventoryReservation.count({
              where: {
                merchantProfileId: merchant.id,
                status: "ACTIVE",
                expiresAt: { lte: cutoffAt },
              },
            })) > 0;
          const resultSnapshot = {
            cutoffAt: cutoffAt.toISOString(),
            processedCount: expiredReferences.length,
            expiredReferences,
            hasMore,
          };
          await database.inventoryReservationExpiryRun.create({
            data: {
              merchantProfileId: merchant.id,
              idempotencyKeyHash: keyHash,
              requestHash,
              requestedLimit: input.limit,
              processedCount: expiredReferences.length,
              cutoffAt,
              actorUserId: userId,
              resultSnapshot,
            },
          });
          return resultSnapshot;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (this.code(error, "P2034"))
        throw new ConflictException("Stock changed concurrently; retry safely");
      if (!this.code(error, "P2002")) throw error;
      const concurrent = await this.prisma.inventoryReservationExpiryRun.findFirst({
        where: { merchantProfileId: merchant.id, idempotencyKeyHash: keyHash },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return concurrent.resultSnapshot;
    }
  }

  async consume(
    id: string,
    input: ConsumeOrderStockReservationDto,
    key: string | undefined,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    this.requireKey(key);
    const keyHash = this.hash(`${merchant.id}:${id}:consume:${key}`);
    const requestHash = this.hash(
      JSON.stringify({ expectedVersion: input.expectedVersion, reason: input.reason.trim() }),
    );
    return this.prisma
      .$transaction(
        async (database) => {
          const reservation = await database.inventoryReservation.findFirst({
            where: { orderId: id, merchantProfileId: merchant.id },
            include: { lines: { orderBy: { id: "asc" } }, order: true },
          });
          if (reservation === null)
            throw new NotFoundException("Active stock reservation not found");
          if (reservation.consumeKeyHash === keyHash) {
            if (reservation.consumeRequestHash !== requestHash)
              throw new ConflictException("Idempotency key payload conflict");
            return this.serialize(reservation);
          }
          if (
            reservation.status !== "ACTIVE" ||
            reservation.version !== input.expectedVersion ||
            new Date() >= reservation.expiresAt
          )
            throw new ConflictException("Stock reservation cannot be consumed");
          if (reservation.order.status !== "READY")
            throw new ConflictException("Only a ready order can consume reserved stock");
          return this.consumeReservation(
            database,
            reservation,
            merchant.id,
            userId,
            reservation.order.publicReference,
            keyHash,
            requestHash,
            input.reason.trim(),
          );
        },
        { isolationLevel: "Serializable" },
      )
      .catch((error: unknown) => {
        if (this.code(error, "P2034"))
          throw new ConflictException("Stock changed concurrently; retry safely");
        throw error;
      });
  }

  async consumeForOrderTransition(
    database: Prisma.TransactionClient,
    reservation: Prisma.InventoryReservationGetPayload<{ include: { lines: true } }>,
    merchantId: string,
    userId: string,
    orderReference: string,
    transitionKeyHash: string,
    reason: string,
  ) {
    if (reservation.status !== "ACTIVE") return;
    if (new Date() >= reservation.expiresAt)
      throw new ConflictException("Expired stock reservation must be released before fulfillment");
    await this.consumeReservation(
      database,
      reservation,
      merchantId,
      userId,
      orderReference,
      this.hash(`${transitionKeyHash}:stock-consume`),
      this.hash(reason),
      reason,
    );
  }

  async releaseForOrderTransition(
    database: Prisma.TransactionClient,
    reservation: Prisma.InventoryReservationGetPayload<{ include: { lines: true } }>,
    merchantId: string,
    userId: string,
    orderReference: string,
    transitionKeyHash: string,
    reason: string,
  ) {
    if (reservation.status !== "ACTIVE") return;
    const keyHash = this.hash(`${transitionKeyHash}:stock-release`);
    const status = new Date() >= reservation.expiresAt ? "EXPIRED" : "RELEASED";
    await this.releaseReservation(
      database,
      reservation,
      merchantId,
      userId,
      orderReference,
      keyHash,
      this.hash(reason),
      reason,
      status,
    );
  }

  private async releaseReservation(
    database: Prisma.TransactionClient,
    reservation: Prisma.InventoryReservationGetPayload<{ include: { lines: true } }>,
    merchantId: string,
    userId: string,
    orderReference: string,
    keyHash: string,
    requestHash: string,
    reason: string,
    status: "RELEASED" | "EXPIRED",
  ) {
    for (const line of reservation.lines) {
      const balance = await database.inventoryBalance.findFirst({
        where: { id: line.inventoryBalanceId, merchantProfileId: merchantId },
      });
      if (balance === null || balance.reservedQuantity < line.quantity)
        throw new ConflictException("Reserved stock is inconsistent");
      const changed = await database.inventoryBalance.updateMany({
        where: {
          id: balance.id,
          merchantProfileId: merchantId,
          version: balance.version,
          reservedQuantity: { gte: line.quantity },
        },
        data: {
          reservedQuantity: { decrement: line.quantity },
          availableQuantity: { increment: line.quantity },
          version: { increment: 1 },
        },
      });
      if (changed.count !== 1)
        throw new ConflictException("Stock changed concurrently; retry safely");
      await this.movement(
        database,
        merchantId,
        balance,
        line.quantity,
        balance.reservedQuantity - line.quantity,
        "RESERVED",
        "RELEASE",
        userId,
        keyHash,
        line.id,
        null,
      );
      await this.movement(
        database,
        merchantId,
        balance,
        line.quantity,
        balance.availableQuantity + line.quantity,
        "AVAILABLE",
        "RELEASE",
        userId,
        keyHash,
        line.id,
        null,
      );
    }
    const updated = await database.inventoryReservation.update({
      where: { id: reservation.id },
      data: {
        status,
        releaseKeyHash: keyHash,
        releaseRequestHash: requestHash,
        releasedByUserId: userId,
        releaseReason: reason,
        releasedAt: new Date(),
        version: { increment: 1 },
      },
      include: { lines: true },
    });
    await this.audit(
      database,
      merchantId,
      userId,
      `merchant.order.stock.${status.toLowerCase()}`,
      orderReference,
      reason,
    );
    return this.serialize(updated);
  }

  private async consumeReservation(
    database: Prisma.TransactionClient,
    reservation: Prisma.InventoryReservationGetPayload<{ include: { lines: true } }>,
    merchantId: string,
    userId: string,
    orderReference: string,
    keyHash: string,
    requestHash: string,
    reason: string,
  ) {
    for (const line of reservation.lines) {
      const balance = await database.inventoryBalance.findFirst({
        where: { id: line.inventoryBalanceId, merchantProfileId: merchantId },
      });
      if (balance === null || balance.reservedQuantity < line.quantity)
        throw new ConflictException("Reserved stock is inconsistent");
      const changed = await database.inventoryBalance.updateMany({
        where: {
          id: balance.id,
          merchantProfileId: merchantId,
          version: balance.version,
          reservedQuantity: { gte: line.quantity },
        },
        data: {
          reservedQuantity: { decrement: line.quantity },
          version: { increment: 1 },
        },
      });
      if (changed.count !== 1)
        throw new ConflictException("Stock changed concurrently; retry safely");
      await this.movement(
        database,
        merchantId,
        balance,
        line.quantity,
        balance.reservedQuantity - line.quantity,
        "RESERVED",
        "SALE",
        userId,
        keyHash,
        line.id,
        null,
      );
    }
    const updated = await database.inventoryReservation.update({
      where: { id: reservation.id },
      data: {
        status: "CONSUMED",
        consumeKeyHash: keyHash,
        consumeRequestHash: requestHash,
        consumedByUserId: userId,
        consumeReason: reason,
        consumedAt: new Date(),
        version: { increment: 1 },
      },
      include: { lines: true },
    });
    await this.audit(
      database,
      merchantId,
      userId,
      "merchant.order.stock.consumed",
      orderReference,
      reason,
    );
    return this.serialize(updated);
  }

  private movement(
    database: Prisma.TransactionClient,
    merchantId: string,
    balance: {
      id: string;
      locationId: string;
      catalogItemId: string;
      catalogVariantId: string | null;
    },
    quantity: bigint,
    after: bigint,
    bucket: "AVAILABLE" | "RESERVED",
    type: "RESERVATION" | "RELEASE" | "SALE",
    userId: string,
    keyHash: string,
    lineId: string,
    expiresAt: Date | null,
  ) {
    const delta =
      bucket === "AVAILABLE"
        ? type === "RESERVATION"
          ? -quantity
          : quantity
        : type === "RESERVATION"
          ? quantity
          : -quantity;
    return database.inventoryMovement.create({
      data: {
        publicReference: `mov_${randomUUID().replaceAll("-", "")}`,
        merchantProfileId: merchantId,
        idempotencyKeyHash: this.hash(`${keyHash}:${lineId}:${bucket}`),
        requestHash: this.hash(`${type}:${quantity.toString()}`),
        inventoryBalanceId: balance.id,
        locationId: balance.locationId,
        catalogItemId: balance.catalogItemId,
        catalogVariantId: balance.catalogVariantId,
        type,
        bucket,
        quantityDelta: delta,
        quantityAfter: after,
        reason: `ORDER_STOCK_${type}`,
        expiresAt,
        actorUserId: userId,
      },
    });
  }
  private audit(
    database: Prisma.TransactionClient,
    merchantId: string,
    userId: string,
    action: string,
    reference: string,
    reason: string | undefined,
  ) {
    return database.merchantAudit.create({
      data: {
        merchantProfileId: merchantId,
        actorUserId: userId,
        action,
        reason: reason ?? null,
        newValue: { orderReference: reference },
      },
    });
  }
  private serialize(value: unknown): unknown {
    if (typeof value === "bigint") return value.toString();
    if (Array.isArray(value)) return value.map((entry) => this.serialize(entry));
    if (typeof value === "object" && value !== null)
      return Object.fromEntries(
        Object.entries(value)
          .filter(
            ([key]) =>
              ![
                "idempotencyKeyHash",
                "requestHash",
                "releaseKeyHash",
                "releaseRequestHash",
                "consumeKeyHash",
                "consumeRequestHash",
              ].includes(key),
          )
          .map(([key, entry]) => [key, this.serialize(entry)]),
      );
    return value;
  }
  private hash(value: string) {
    return createHash("sha256").update(value).digest("hex");
  }
  private requireKey(key: string | undefined): asserts key is string {
    if (key === undefined || !/^[A-Za-z0-9._:-]{16,200}$/.test(key))
      throw new BadRequestException("A valid Idempotency-Key header is required");
  }
  private code(error: unknown, code: string) {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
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
}
