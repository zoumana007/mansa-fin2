import { createHash, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { MerchantOrderFulfillmentStatus } from "../generated/prisma/enums.js";
import type {
  CreateOrderFulfillmentProofDto,
  CreateMerchantOrderDto,
  TransitionMerchantOrderDto,
  TransitionMerchantOrderLineDto,
} from "./dto/order.dto.js";
import { MerchantOrderStockService } from "./merchant-order-stock.service.js";

const ORDER_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  DRAFT: ["PENDING_CONFIRMATION", "CANCELLED"],
  PENDING_CONFIRMATION: ["CONFIRMED", "CANCELLED", "EXPIRED"],
  CONFIRMED: ["ACCEPTED", "CANCELLED", "REJECTED"],
  ACCEPTED: ["IN_PREPARATION", "CANCELLED"],
  IN_PREPARATION: ["READY", "CANCELLED"],
  READY: ["FULFILLED", "IN_DELIVERY"],
  FULFILLED: ["COMPLETED"],
  IN_DELIVERY: ["DELIVERED"],
  DELIVERED: ["COMPLETED"],
  COMPLETED: ["RETURN_REQUESTED", "CLOSED"],
  RETURN_REQUESTED: ["PARTIALLY_RETURNED", "RETURNED"],
  PARTIALLY_RETURNED: ["RETURNED", "CLOSED"],
  RETURNED: ["CLOSED"],
};

const LINE_PREPARATION_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  PENDING: ["IN_PREPARATION"],
  IN_PREPARATION: ["READY"],
};

@Injectable()
export class MerchantOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: MerchantOrderStockService,
  ) {}

  async list(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const orders = await this.prisma.merchantOrder.findMany({
      where: { merchantProfileId: merchant.id },
      include: {
        lines: { orderBy: { createdAt: "asc" } },
        stockReservation: {
          select: { publicReference: true, status: true, version: true, expiresAt: true },
        },
        fulfillmentProofs: {
          select: { publicReference: true, kind: true, method: true, recordedAt: true },
          orderBy: { recordedAt: "asc" },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    return orders.map((order) => this.serialize(order));
  }

  async get(id: string, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const order = await this.prisma.merchantOrder.findFirst({
      where: { id, merchantProfileId: merchant.id },
      include: {
        lines: { orderBy: { createdAt: "asc" } },
        stockReservation: {
          select: { publicReference: true, status: true, version: true, expiresAt: true },
        },
        fulfillmentProofs: {
          select: { publicReference: true, kind: true, method: true, recordedAt: true },
          orderBy: { recordedAt: "asc" },
        },
      },
    });
    if (order === null) throw new NotFoundException("Merchant order not found");
    return this.serialize(order);
  }

  async create(input: CreateMerchantOrderDto, key: string | undefined, userId: string) {
    const merchant = await this.requireMerchant(userId);
    this.requireIdempotencyKey(key);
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

  async transition(
    id: string,
    input: TransitionMerchantOrderDto,
    key: string | undefined,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    this.requireIdempotencyKey(key);
    const idempotencyKeyHash = this.hash(`${merchant.id}:${id}:${key}`);
    const requestHash = this.hash(
      JSON.stringify({
        expectedVersion: input.expectedVersion,
        targetStatus: input.targetStatus,
        reason: input.reason.trim(),
      }),
    );
    const replay = await this.prisma.merchantOrderCommand.findFirst({
      where: { orderId: id, merchantProfileId: merchant.id, idempotencyKeyHash },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return replay.resultSnapshot;
    }
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const current = await database.merchantOrder.findFirst({
            where: {
              id,
              merchantProfileId: merchant.id,
              organizationId: merchant.organization.id,
              environment: merchant.environment,
            },
            include: {
              lines: { include: { catalogItem: { select: { type: true } } } },
              fulfillmentProofs: { select: { kind: true } },
            },
          });
          if (current === null) throw new NotFoundException("Merchant order not found");
          const allowed = ORDER_TRANSITIONS[current.status]?.includes(input.targetStatus) === true;
          if (!allowed || current.version !== input.expectedVersion)
            throw new ConflictException("Merchant order transition is not allowed");
          if (input.targetStatus === "CANCELLED" && current.paymentStatus !== "UNPAID")
            throw new ConflictException(
              "A paid order requires the financial cancellation workflow",
            );
          if (input.targetStatus === "READY") {
            const hasReadyLine = current.lines.some((line) => line.preparationStatus === "READY");
            const allLinesResolved = current.lines.every(
              (line) => line.preparationStatus === "READY",
            );
            if (!hasReadyLine || !allLinesResolved)
              throw new ConflictException("Every active order line must be ready");
          }
          this.requireFulfillmentRoute(current.status, input.targetStatus, current.fulfillmentMode);
          if (
            input.targetStatus === "FULFILLED" &&
            !current.fulfillmentProofs.some(({ kind }) => kind === "PICKUP_HANDOFF")
          )
            throw new ConflictException("Pickup handoff proof is required");
          if (
            input.targetStatus === "DELIVERED" &&
            !current.fulfillmentProofs.some(({ kind }) => kind === "DELIVERY_COMPLETION")
          )
            throw new ConflictException("Delivery completion proof is required");
          const releasesStock = ["CANCELLED", "REJECTED", "EXPIRED"].includes(input.targetStatus);
          const consumesStock = ["FULFILLED", "IN_DELIVERY"].includes(input.targetStatus);
          const reservation =
            releasesStock || consumesStock
              ? await database.inventoryReservation.findFirst({
                  where: {
                    orderId: current.id,
                    merchantProfileId: merchant.id,
                  },
                  include: { lines: { orderBy: { id: "asc" } } },
                })
              : null;
          const changed = await database.merchantOrder.updateMany({
            where: {
              id: current.id,
              merchantProfileId: merchant.id,
              environment: merchant.environment,
              status: current.status,
              version: input.expectedVersion,
            },
            data: {
              status: input.targetStatus,
              fulfillmentStatus: this.fulfillmentStatus(
                input.targetStatus,
                current.fulfillmentStatus,
              ),
              version: { increment: 1 },
              ...(input.targetStatus === "CONFIRMED" ? { confirmedAt: new Date() } : {}),
              ...(input.targetStatus === "CANCELLED" ? { cancelledAt: new Date() } : {}),
              ...(input.targetStatus === "COMPLETED" ? { completedAt: new Date() } : {}),
            },
          });
          if (changed.count !== 1)
            throw new ConflictException("Merchant order transition is not allowed");
          if (releasesStock && reservation !== null) {
            await this.stock.releaseForOrderTransition(
              database,
              reservation,
              merchant.id,
              userId,
              current.publicReference,
              idempotencyKeyHash,
              `ORDER_${input.targetStatus}:${input.reason.trim()}`,
            );
          }
          if (consumesStock) {
            const hasPhysicalLine = current.lines.some(
              (line) => line.catalogItem.type === "PRODUCT",
            );
            if (hasPhysicalLine && reservation === null)
              throw new ConflictException("Physical order requires an active stock reservation");
            if (reservation?.status === "ACTIVE")
              await this.stock.consumeForOrderTransition(
                database,
                reservation,
                merchant.id,
                userId,
                current.publicReference,
                idempotencyKeyHash,
                `ORDER_${input.targetStatus}:${input.reason.trim()}`,
              );
            else if (hasPhysicalLine && reservation?.status !== "CONSUMED")
              throw new ConflictException("Physical order stock reservation is not consumable");
          }
          const updated = await database.merchantOrder.findUniqueOrThrow({
            where: { id: current.id },
            include: { lines: { orderBy: { createdAt: "asc" } } },
          });
          const resultSnapshot = {
            orderId: updated.id,
            publicReference: updated.publicReference,
            previousStatus: current.status,
            status: updated.status,
            version: updated.version,
            changedAt: updated.updatedAt.toISOString(),
          };
          await database.merchantOrderCommand.create({
            data: {
              orderId: current.id,
              merchantProfileId: merchant.id,
              idempotencyKeyHash,
              requestHash,
              fromStatus: current.status,
              toStatus: input.targetStatus,
              orderVersion: updated.version,
              actorUserId: userId,
              reason: input.reason.trim(),
              resultSnapshot,
            },
          });
          await database.merchantAudit.create({
            data: {
              merchantProfileId: merchant.id,
              actorUserId: userId,
              action: "merchant.order.transition",
              reason: input.reason.trim(),
              previousValue: {
                orderReference: current.publicReference,
                status: current.status,
                version: current.version,
              },
              newValue: {
                orderReference: updated.publicReference,
                status: updated.status,
                version: updated.version,
              },
            },
          });
          return resultSnapshot;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (this.isPrismaCode(error, "P2034"))
        throw new ConflictException("Concurrent merchant order update; retry safely");
      if (!this.isPrismaCode(error, "P2002")) throw error;
      const concurrent = await this.prisma.merchantOrderCommand.findFirst({
        where: { orderId: id, merchantProfileId: merchant.id, idempotencyKeyHash },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return concurrent.resultSnapshot;
    }
  }

  async transitionLine(
    orderId: string,
    lineId: string,
    input: TransitionMerchantOrderLineDto,
    key: string | undefined,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    this.requireIdempotencyKey(key);
    const idempotencyKeyHash = this.hash(`${merchant.id}:${orderId}:${lineId}:${key}`);
    const requestHash = this.hash(
      JSON.stringify({
        expectedVersion: input.expectedVersion,
        targetStatus: input.targetStatus,
        reason: input.reason.trim(),
      }),
    );
    const replay = await this.prisma.merchantOrderLineCommand.findFirst({
      where: { orderLineId: lineId, merchantProfileId: merchant.id, idempotencyKeyHash },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return replay.resultSnapshot;
    }
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const current = await database.merchantOrderLine.findFirst({
            where: { id: lineId, orderId, merchantProfileId: merchant.id },
            include: { order: { select: { publicReference: true, status: true } } },
          });
          if (current === null) throw new NotFoundException("Merchant order line not found");
          if (current.order.status !== "IN_PREPARATION")
            throw new ConflictException("Order is not open for line preparation");
          const allowed =
            LINE_PREPARATION_TRANSITIONS[current.preparationStatus]?.includes(
              input.targetStatus,
            ) === true;
          if (!allowed || current.version !== input.expectedVersion)
            throw new ConflictException("Order line preparation transition is not allowed");
          const changed = await database.merchantOrderLine.updateMany({
            where: {
              id: current.id,
              orderId,
              merchantProfileId: merchant.id,
              preparationStatus: current.preparationStatus,
              version: input.expectedVersion,
            },
            data: {
              preparationStatus: input.targetStatus,
              version: { increment: 1 },
            },
          });
          if (changed.count !== 1)
            throw new ConflictException("Order line preparation transition is not allowed");
          const updated = await database.merchantOrderLine.findUniqueOrThrow({
            where: { id: current.id },
          });
          const resultSnapshot = {
            orderId,
            orderLineId: updated.id,
            previousStatus: current.preparationStatus,
            status: updated.preparationStatus,
            version: updated.version,
            changedAt: updated.updatedAt.toISOString(),
          };
          await database.merchantOrderLineCommand.create({
            data: {
              orderLineId: current.id,
              orderId,
              merchantProfileId: merchant.id,
              idempotencyKeyHash,
              requestHash,
              fromStatus: current.preparationStatus,
              toStatus: input.targetStatus,
              lineVersion: updated.version,
              actorUserId: userId,
              reason: input.reason.trim(),
              resultSnapshot,
            },
          });
          await database.merchantAudit.create({
            data: {
              merchantProfileId: merchant.id,
              actorUserId: userId,
              action: "merchant.order.line.preparation.transition",
              reason: input.reason.trim(),
              previousValue: {
                orderReference: current.order.publicReference,
                orderLineId: current.id,
                preparationStatus: current.preparationStatus,
                version: current.version,
              },
              newValue: {
                orderReference: current.order.publicReference,
                orderLineId: updated.id,
                preparationStatus: updated.preparationStatus,
                version: updated.version,
              },
            },
          });
          return resultSnapshot;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (this.isPrismaCode(error, "P2034"))
        throw new ConflictException("Concurrent order line update; retry safely");
      if (!this.isPrismaCode(error, "P2002")) throw error;
      const concurrent = await this.prisma.merchantOrderLineCommand.findFirst({
        where: { orderLineId: lineId, merchantProfileId: merchant.id, idempotencyKeyHash },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return concurrent.resultSnapshot;
    }
  }

  async createFulfillmentProof(
    orderId: string,
    input: CreateOrderFulfillmentProofDto,
    key: string | undefined,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    this.requireIdempotencyKey(key);
    const idempotencyKeyHash = this.hash(`${merchant.id}:${orderId}:fulfillment-proof:${key}`);
    const requestHash = this.hash(
      JSON.stringify({
        kind: input.kind,
        method: input.method,
        evidenceReference: input.evidenceReference.trim(),
        expectedOrderVersion: input.expectedOrderVersion,
      }),
    );
    const replay = await this.prisma.merchantOrderFulfillmentProof.findFirst({
      where: { merchantProfileId: merchant.id, idempotencyKeyHash },
      select: {
        publicReference: true,
        kind: true,
        method: true,
        orderVersion: true,
        recordedAt: true,
        requestHash: true,
      },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return {
        publicReference: replay.publicReference,
        kind: replay.kind,
        method: replay.method,
        orderVersion: replay.orderVersion,
        recordedAt: replay.recordedAt,
      };
    }
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const order = await database.merchantOrder.findFirst({
            where: { id: orderId, merchantProfileId: merchant.id },
            select: {
              id: true,
              publicReference: true,
              status: true,
              fulfillmentMode: true,
              version: true,
            },
          });
          if (order === null) throw new NotFoundException("Merchant order not found");
          if (order.version !== input.expectedOrderVersion)
            throw new ConflictException("Merchant order was modified");
          const delivery = this.isDeliveryMode(order.fulfillmentMode);
          const validState =
            (input.kind === "PICKUP_HANDOFF" && !delivery && order.status === "READY") ||
            (input.kind === "DELIVERY_COMPLETION" && delivery && order.status === "IN_DELIVERY");
          if (!validState)
            throw new ConflictException("Fulfillment proof does not match the order state");
          const proof = await database.merchantOrderFulfillmentProof.create({
            data: {
              publicReference: `ofp_${randomUUID().replaceAll("-", "")}`,
              merchantProfileId: merchant.id,
              orderId: order.id,
              kind: input.kind,
              method: input.method,
              evidenceReferenceHash: this.hash(input.evidenceReference.trim()),
              idempotencyKeyHash,
              requestHash,
              orderVersion: order.version,
              recordedByUserId: userId,
            },
            select: {
              publicReference: true,
              kind: true,
              method: true,
              orderVersion: true,
              recordedAt: true,
            },
          });
          await database.merchantAudit.create({
            data: {
              merchantProfileId: merchant.id,
              actorUserId: userId,
              action: "merchant.order.fulfillment.proof.create",
              newValue: {
                orderReference: order.publicReference,
                proofReference: proof.publicReference,
                kind: proof.kind,
                method: proof.method,
                orderVersion: proof.orderVersion,
              },
            },
          });
          return proof;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (this.isPrismaCode(error, "P2034"))
        throw new ConflictException("Concurrent fulfillment proof update; retry safely");
      if (!this.isPrismaCode(error, "P2002")) throw error;
      const concurrent = await this.prisma.merchantOrderFulfillmentProof.findFirst({
        where: { merchantProfileId: merchant.id, idempotencyKeyHash },
        select: {
          publicReference: true,
          kind: true,
          method: true,
          orderVersion: true,
          recordedAt: true,
          requestHash: true,
        },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return {
        publicReference: concurrent.publicReference,
        kind: concurrent.kind,
        method: concurrent.method,
        orderVersion: concurrent.orderVersion,
        recordedAt: concurrent.recordedAt,
      };
    }
  }

  private serialize(value: unknown): unknown {
    if (typeof value === "bigint") return value.toString();
    if (Array.isArray(value)) return value.map((entry: unknown) => this.serialize(entry));
    if (typeof value === "object" && value !== null)
      return Object.fromEntries(
        Object.entries(value)
          .filter(
            ([key]) =>
              !["idempotencyKeyHash", "requestHash", "evidenceReferenceHash"].includes(key),
          )
          .map(([key, entry]) => [key, this.serialize(entry)]),
      );
    return value;
  }
  private hash(value: string) {
    return createHash("sha256").update(value).digest("hex");
  }
  private requireIdempotencyKey(key: string | undefined): asserts key is string {
    if (key === undefined || !/^[A-Za-z0-9._:-]{16,200}$/.test(key))
      throw new BadRequestException("A valid Idempotency-Key header is required");
  }
  private isPrismaCode(error: unknown, code: string) {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
  }
  private requireFulfillmentRoute(
    currentStatus: string,
    targetStatus: string,
    mode: CreateMerchantOrderDto["fulfillmentMode"],
  ) {
    if (currentStatus !== "READY") return;
    const delivery = this.isDeliveryMode(mode);
    if ((delivery && targetStatus !== "IN_DELIVERY") || (!delivery && targetStatus !== "FULFILLED"))
      throw new ConflictException("Fulfillment transition does not match the order mode");
  }
  private isDeliveryMode(mode: CreateMerchantOrderDto["fulfillmentMode"]) {
    return ["MERCHANT_DELIVERY", "PARTNER_DELIVERY", "CUSTOMER_CARRIER"].includes(mode);
  }
  private fulfillmentStatus(
    targetStatus: string,
    currentStatus: MerchantOrderFulfillmentStatus,
  ): MerchantOrderFulfillmentStatus {
    const statuses: Readonly<Record<string, MerchantOrderFulfillmentStatus>> = {
      READY: "READY",
      FULFILLED: "PICKED_UP",
      IN_DELIVERY: "IN_TRANSIT",
      DELIVERED: "DELIVERED",
      RETURN_REQUESTED: "RETURNING",
      PARTIALLY_RETURNED: "RETURNING",
      RETURNED: "RETURNED",
    };
    return statuses[targetStatus] ?? currentStatus;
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
