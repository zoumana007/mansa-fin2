import { createHash, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type {
  CreateMerchantOrderReturnDto,
  DecideMerchantOrderReturnDto,
} from "./dto/order-return.dto.js";

@Injectable()
export class MerchantOrderReturnService {
  constructor(private readonly prisma: PrismaService) {}

  async get(id: string, userId: string) {
    const merchant = await this.requireMerchant(userId);
    const request = await this.prisma.merchantOrderReturn.findFirst({
      where: { id, merchantProfileId: merchant.id },
      include: { lines: { orderBy: { createdAt: "asc" } } },
    });
    if (request === null) throw new NotFoundException("Merchant order return not found");
    return this.serialize(request);
  }

  async create(input: CreateMerchantOrderReturnDto, key: string | undefined, userId: string) {
    const merchant = await this.requireMerchant(userId);
    this.requireIdempotencyKey(key);
    const normalizedLines = input.lines
      .map((line) => ({ orderLineId: line.orderLineId, quantity: line.quantity }))
      .sort((left, right) => left.orderLineId.localeCompare(right.orderLineId));
    if (
      new Set(normalizedLines.map(({ orderLineId }) => orderLineId)).size !== normalizedLines.length
    )
      throw new BadRequestException("A return cannot contain duplicate order lines");
    const idempotencyKeyHash = this.hash(`${merchant.id}:order-return:${key}`);
    const requestHash = this.hash(
      JSON.stringify({
        orderId: input.orderId,
        expectedOrderVersion: input.expectedOrderVersion,
        method: input.method,
        reasonCode: input.reasonCode,
        reasonDetails: input.reasonDetails?.trim() ?? null,
        evidenceReference: input.evidenceReference?.trim() ?? null,
        lines: normalizedLines,
      }),
    );
    const replay = await this.prisma.merchantOrderReturn.findFirst({
      where: { merchantProfileId: merchant.id, idempotencyKeyHash },
      include: { lines: { orderBy: { createdAt: "asc" } } },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return this.serialize(replay);
    }
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const order = await database.merchantOrder.findFirst({
            where: {
              id: input.orderId,
              merchantProfileId: merchant.id,
              organizationId: merchant.organization.id,
              environment: merchant.environment,
            },
            include: {
              lines: { orderBy: { id: "asc" } },
              returns: {
                where: { status: { notIn: ["REJECTED", "CANCELLED"] } },
                include: { lines: true },
              },
            },
          });
          if (order === null) throw new NotFoundException("Merchant order not found");
          if (
            !["COMPLETED", "RETURN_REQUESTED", "PARTIALLY_RETURNED"].includes(order.status) ||
            order.version !== input.expectedOrderVersion
          )
            throw new ConflictException(
              "Order cannot accept a return request in its current state",
            );
          const existingQuantities = new Map<string, bigint>();
          for (const existing of order.returns)
            for (const line of existing.lines)
              existingQuantities.set(
                line.orderLineId,
                (existingQuantities.get(line.orderLineId) ?? 0n) + line.requestedQuantity,
              );
          const returnLines = normalizedLines.map((inputLine) => {
            const orderLine = order.lines.find(({ id }) => id === inputLine.orderLineId);
            if (orderLine === undefined)
              throw new NotFoundException("Merchant order line not found");
            const quantity = BigInt(inputLine.quantity);
            const alreadyRequested = existingQuantities.get(orderLine.id) ?? 0n;
            if (alreadyRequested + quantity > orderLine.quantity)
              throw new ConflictException("Return quantity exceeds the remaining ordered quantity");
            return {
              merchantProfileId: merchant.id,
              orderLineId: orderLine.id,
              requestedQuantity: quantity,
            };
          });
          let orderVersion = order.version;
          if (order.status === "COMPLETED") {
            const changed = await database.merchantOrder.updateMany({
              where: {
                id: order.id,
                merchantProfileId: merchant.id,
                status: "COMPLETED",
                version: order.version,
              },
              data: {
                status: "RETURN_REQUESTED",
                fulfillmentStatus: "RETURNING",
                version: { increment: 1 },
              },
            });
            if (changed.count !== 1)
              throw new ConflictException("Order was modified concurrently; retry safely");
            orderVersion += 1;
            await database.merchantOrderCommand.create({
              data: {
                orderId: order.id,
                merchantProfileId: merchant.id,
                idempotencyKeyHash,
                requestHash,
                fromStatus: "COMPLETED",
                toStatus: "RETURN_REQUESTED",
                orderVersion,
                actorUserId: userId,
                reason: `RETURN_REQUEST:${input.reasonCode}`,
                resultSnapshot: {
                  orderId: order.id,
                  publicReference: order.publicReference,
                  previousStatus: "COMPLETED",
                  status: "RETURN_REQUESTED",
                  version: orderVersion,
                },
              },
            });
          }
          const created = await database.merchantOrderReturn.create({
            data: {
              publicReference: `ret_${randomUUID().replaceAll("-", "")}`,
              merchantProfileId: merchant.id,
              orderId: order.id,
              method: input.method,
              reasonCode: input.reasonCode,
              ...(input.reasonDetails === undefined
                ? {}
                : { reasonDetails: input.reasonDetails.trim() }),
              ...(input.evidenceReference === undefined
                ? {}
                : { evidenceReferenceHash: this.hash(input.evidenceReference.trim()) }),
              idempotencyKeyHash,
              requestHash,
              orderVersion,
              createdByUserId: userId,
              lines: { create: returnLines },
            },
            include: { lines: { orderBy: { createdAt: "asc" } } },
          });
          await database.merchantAudit.create({
            data: {
              merchantProfileId: merchant.id,
              actorUserId: userId,
              action: "merchant.order.return.create",
              reason: input.reasonDetails?.trim() ?? input.reasonCode,
              newValue: {
                orderReference: order.publicReference,
                returnReference: created.publicReference,
                method: created.method,
                status: created.status,
                reasonCode: created.reasonCode,
                lineCount: created.lines.length,
                orderVersion,
              },
            },
          });
          return this.serialize(created);
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (this.isPrismaCode(error, "P2034"))
        throw new ConflictException("Concurrent return request; retry safely");
      if (!this.isPrismaCode(error, "P2002")) throw error;
      const concurrent = await this.prisma.merchantOrderReturn.findFirst({
        where: { merchantProfileId: merchant.id, idempotencyKeyHash },
        include: { lines: { orderBy: { createdAt: "asc" } } },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return this.serialize(concurrent);
    }
  }

  async decide(
    id: string,
    input: DecideMerchantOrderReturnDto,
    key: string | undefined,
    userId: string,
  ) {
    const merchant = await this.requireMerchant(userId);
    this.requireIdempotencyKey(key);
    const idempotencyKeyHash = this.hash(`${merchant.id}:${id}:return-decision:${key}`);
    const requestHash = this.hash(
      JSON.stringify({
        targetStatus: input.targetStatus,
        expectedVersion: input.expectedVersion,
        reason: input.reason.trim(),
      }),
    );
    const replay = await this.prisma.merchantOrderReturnCommand.findFirst({
      where: { returnId: id, merchantProfileId: merchant.id, idempotencyKeyHash },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return replay.resultSnapshot;
    }
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const current = await database.merchantOrderReturn.findFirst({
            where: { id, merchantProfileId: merchant.id },
            include: { order: true },
          });
          if (current === null) throw new NotFoundException("Merchant order return not found");
          if (current.status !== "REQUESTED" || current.version !== input.expectedVersion)
            throw new ConflictException("Return decision is not allowed");
          const changed = await database.merchantOrderReturn.updateMany({
            where: {
              id: current.id,
              merchantProfileId: merchant.id,
              status: "REQUESTED",
              version: input.expectedVersion,
            },
            data: {
              status: input.targetStatus,
              version: { increment: 1 },
              decidedByUserId: userId,
              decisionReason: input.reason.trim(),
              decidedAt: new Date(),
            },
          });
          if (changed.count !== 1) throw new ConflictException("Return decision is not allowed");
          let orderStatus = current.order.status;
          let orderVersion = current.order.version;
          if (["REJECTED", "CANCELLED"].includes(input.targetStatus)) {
            const otherActiveReturns = await database.merchantOrderReturn.count({
              where: {
                orderId: current.orderId,
                merchantProfileId: merchant.id,
                id: { not: current.id },
                status: { in: ["REQUESTED", "APPROVED", "PARTIALLY_RECEIVED", "RECEIVED"] },
              },
            });
            if (otherActiveReturns === 0 && current.order.status === "RETURN_REQUESTED") {
              const restoredFulfillmentStatus = this.isDeliveryMode(current.order.fulfillmentMode)
                ? "DELIVERED"
                : "PICKED_UP";
              const orderChanged = await database.merchantOrder.updateMany({
                where: {
                  id: current.order.id,
                  merchantProfileId: merchant.id,
                  status: "RETURN_REQUESTED",
                  version: current.order.version,
                },
                data: {
                  status: "COMPLETED",
                  fulfillmentStatus: restoredFulfillmentStatus,
                  version: { increment: 1 },
                },
              });
              if (orderChanged.count !== 1)
                throw new ConflictException("Order was modified concurrently; retry safely");
              orderStatus = "COMPLETED";
              orderVersion += 1;
              await database.merchantOrderCommand.create({
                data: {
                  orderId: current.order.id,
                  merchantProfileId: merchant.id,
                  idempotencyKeyHash,
                  requestHash,
                  fromStatus: "RETURN_REQUESTED",
                  toStatus: "COMPLETED",
                  orderVersion,
                  actorUserId: userId,
                  reason: `RETURN_${input.targetStatus}:${input.reason.trim()}`,
                  resultSnapshot: {
                    orderId: current.order.id,
                    publicReference: current.order.publicReference,
                    previousStatus: "RETURN_REQUESTED",
                    status: orderStatus,
                    version: orderVersion,
                  },
                },
              });
            }
          }
          const resultSnapshot = {
            returnId: current.id,
            publicReference: current.publicReference,
            previousStatus: current.status,
            status: input.targetStatus,
            version: current.version + 1,
            orderStatus,
            orderVersion,
          };
          await database.merchantOrderReturnCommand.create({
            data: {
              returnId: current.id,
              merchantProfileId: merchant.id,
              idempotencyKeyHash,
              requestHash,
              fromStatus: current.status,
              toStatus: input.targetStatus,
              returnVersion: current.version + 1,
              actorUserId: userId,
              reason: input.reason.trim(),
              resultSnapshot,
            },
          });
          await database.merchantAudit.create({
            data: {
              merchantProfileId: merchant.id,
              actorUserId: userId,
              action: "merchant.order.return.decision",
              reason: input.reason.trim(),
              previousValue: {
                returnReference: current.publicReference,
                status: current.status,
                version: current.version,
              },
              newValue: {
                returnReference: current.publicReference,
                status: input.targetStatus,
                version: current.version + 1,
                orderStatus,
                orderVersion,
              },
            },
          });
          return resultSnapshot;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (this.isPrismaCode(error, "P2034"))
        throw new ConflictException("Concurrent return decision; retry safely");
      if (!this.isPrismaCode(error, "P2002")) throw error;
      const concurrent = await this.prisma.merchantOrderReturnCommand.findFirst({
        where: { returnId: id, merchantProfileId: merchant.id, idempotencyKeyHash },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return concurrent.resultSnapshot;
    }
  }

  private serialize(value: unknown): unknown {
    if (typeof value === "bigint") return value.toString();
    if (Array.isArray(value)) return value.map((entry: unknown) => this.serialize(entry));
    if (typeof value === "object" && value !== null)
      return Object.fromEntries(
        Object.entries(value)
          .filter(
            ([field]) =>
              !["idempotencyKeyHash", "requestHash", "evidenceReferenceHash"].includes(field),
          )
          .map(([field, entry]) => [field, this.serialize(entry)]),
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
  private isDeliveryMode(mode: string) {
    return ["MERCHANT_DELIVERY", "PARTNER_DELIVERY", "CUSTOMER_CARRIER"].includes(mode);
  }
  private async requireMerchant(userId: string) {
    const merchant = await this.prisma.merchantProfile.findUnique({
      where: { ownerUserId: userId },
      select: {
        id: true,
        status: true,
        kybStatus: true,
        environment: true,
        organization: { select: { id: true, status: true } },
      },
    });
    if (merchant === null) throw new NotFoundException("Merchant profile not found");
    if (
      merchant.status !== "ACTIVE" ||
      merchant.kybStatus !== "APPROVED" ||
      merchant.organization?.status !== "ACTIVE"
    )
      throw new BadRequestException("Active Merchant with approved KYB is required");
    const organization = merchant.organization;
    return { ...merchant, organization };
  }
}
