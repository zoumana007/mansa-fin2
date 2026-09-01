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
  CreateInventoryTransferDto,
  ReceiveInventoryTransferDto,
  TransitionInventoryTransferDto,
} from "./dto/inventory.dto.js";

@Injectable()
export class MerchantInventoryTransferService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const merchant = await this.requireMerchant(userId);
    const transfers = await this.prisma.inventoryTransfer.findMany({
      where: { merchantProfileId: merchant.id },
      include: { lines: { orderBy: { createdAt: "asc" } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    return transfers.map((transfer) => this.serializeBigInts(transfer));
  }

  async create(input: CreateInventoryTransferDto, key: string | undefined, userId: string) {
    const merchant = await this.requireMerchant(userId);
    if (key === undefined || !/^[A-Za-z0-9._:-]{16,200}$/.test(key))
      throw new BadRequestException("A valid Idempotency-Key header is required");
    if (input.sourceLocationId === input.destinationLocationId)
      throw new BadRequestException("Stock transfer locations must be different");
    const lines = input.lines.map((line) => ({
      catalogItemId: line.catalogItemId,
      catalogVariantId: line.catalogVariantId ?? null,
      quantity: line.quantity,
      stockKey:
        line.catalogVariantId === undefined
          ? `item:${line.catalogItemId}`
          : `variant:${line.catalogVariantId}`,
    }));
    if (new Set(lines.map(({ stockKey }) => stockKey)).size !== lines.length)
      throw new BadRequestException("A stock transfer cannot contain duplicate products");
    const idempotencyKeyHash = this.hash(`${merchant.id}:${key}`);
    const requestHash = this.hash(
      JSON.stringify({
        sourceLocationId: input.sourceLocationId,
        destinationLocationId: input.destinationLocationId,
        reason: input.reason.trim(),
        lines,
      }),
    );
    const replay = await this.prisma.inventoryTransfer.findFirst({
      where: { merchantProfileId: merchant.id, idempotencyKeyHash },
      include: { lines: true },
    });
    if (replay !== null) {
      if (replay.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another payload");
      return this.serializeBigInts(replay);
    }
    try {
      return await this.prisma.$transaction(async (database) => {
        const locations = await database.inventoryLocation.findMany({
          where: {
            id: { in: [input.sourceLocationId, input.destinationLocationId] },
            merchantProfileId: merchant.id,
            status: "ACTIVE",
          },
        });
        if (locations.length !== 2)
          throw new NotFoundException("Active stock transfer locations not found");
        for (const line of lines) {
          const balance = await database.inventoryBalance.findFirst({
            where: {
              merchantProfileId: merchant.id,
              locationId: input.sourceLocationId,
              stockKey: line.stockKey,
            },
          });
          if (balance?.catalogItemId !== line.catalogItemId)
            throw new NotFoundException("Source stock balance not found");
        }
        const transfer = await database.inventoryTransfer.create({
          data: {
            publicReference: `trf_${randomUUID().replaceAll("-", "")}`,
            merchantProfileId: merchant.id,
            sourceLocationId: input.sourceLocationId,
            destinationLocationId: input.destinationLocationId,
            idempotencyKeyHash,
            requestHash,
            reason: input.reason.trim(),
            createdByUserId: userId,
            lines: {
              create: lines.map((line) => ({
                merchantProfileId: merchant.id,
                catalogItemId: line.catalogItemId,
                catalogVariantId: line.catalogVariantId,
                stockKey: line.stockKey,
                requestedQuantity: BigInt(line.quantity),
              })),
            },
          },
          include: { lines: true },
        });
        await this.audit(
          database,
          merchant.id,
          userId,
          "merchant.inventory.transfer.create",
          transfer.publicReference,
          input.reason,
        );
        return this.serializeBigInts(transfer);
      });
    } catch (error) {
      if (!this.isPrismaCode(error, "P2002")) throw error;
      const concurrent = await this.prisma.inventoryTransfer.findFirst({
        where: { merchantProfileId: merchant.id, idempotencyKeyHash },
        include: { lines: true },
      });
      if (concurrent?.requestHash !== requestHash) throw error;
      return this.serializeBigInts(concurrent);
    }
  }

  request(id: string, input: TransitionInventoryTransferDto, userId: string) {
    return this.simpleTransition(
      id,
      input,
      userId,
      "DRAFT",
      "REQUESTED",
      "requestedAt",
      "merchant.inventory.transfer.request",
    );
  }
  dispatch(id: string, input: TransitionInventoryTransferDto, userId: string) {
    return this.simpleTransition(
      id,
      input,
      userId,
      "APPROVED",
      "IN_TRANSIT",
      "dispatchedAt",
      "merchant.inventory.transfer.dispatch",
      "dispatchedByUserId",
    );
  }
  cancel(id: string, input: TransitionInventoryTransferDto, userId: string) {
    return this.simpleTransition(
      id,
      input,
      userId,
      ["DRAFT", "REQUESTED"],
      "CANCELLED",
      "cancelledAt",
      "merchant.inventory.transfer.cancel",
    );
  }

  async approve(id: string, input: TransitionInventoryTransferDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    return this.prisma.$transaction(
      async (database) => {
        const transfer = await database.inventoryTransfer.findFirst({
          where: { id, merchantProfileId: merchant.id },
          include: { lines: true },
        });
        if (transfer === null) throw new NotFoundException("Inventory transfer not found");
        if (transfer.status !== "REQUESTED" || transfer.version !== input.expectedVersion)
          throw new ConflictException("Inventory transfer cannot be approved");
        for (const line of transfer.lines) {
          const balance = await database.inventoryBalance.findFirst({
            where: {
              merchantProfileId: merchant.id,
              locationId: transfer.sourceLocationId,
              stockKey: line.stockKey,
            },
          });
          if (balance === null || balance.availableQuantity < line.requestedQuantity)
            throw new ConflictException("Insufficient source stock for transfer");
          const changed = await database.inventoryBalance.updateMany({
            where: { id: balance.id, merchantProfileId: merchant.id, version: balance.version },
            data: {
              availableQuantity: { decrement: line.requestedQuantity },
              inTransferQuantity: { increment: line.requestedQuantity },
              version: { increment: 1 },
            },
          });
          if (changed.count !== 1)
            throw new ConflictException("Source stock was modified during approval");
          await this.movement(
            database,
            merchant.id,
            transfer,
            line,
            balance.id,
            transfer.sourceLocationId,
            "AVAILABLE",
            -line.requestedQuantity,
            balance.availableQuantity - line.requestedQuantity,
            `${input.reason.trim()} · sortie transfert`,
            userId,
            "approve-out",
          );
          await this.movement(
            database,
            merchant.id,
            transfer,
            line,
            balance.id,
            transfer.sourceLocationId,
            "IN_TRANSFER",
            line.requestedQuantity,
            balance.inTransferQuantity + line.requestedQuantity,
            `${input.reason.trim()} · mise en transit`,
            userId,
            "approve-transit",
          );
        }
        const updated = await database.inventoryTransfer.update({
          where: { id: transfer.id },
          data: {
            status: "APPROVED",
            approvedByUserId: userId,
            approvedAt: new Date(),
            version: { increment: 1 },
          },
          include: { lines: true },
        });
        await this.audit(
          database,
          merchant.id,
          userId,
          "merchant.inventory.transfer.approve",
          transfer.publicReference,
          input.reason,
        );
        return this.serializeBigInts(updated);
      },
      { isolationLevel: "Serializable" },
    );
  }

  async receive(id: string, input: ReceiveInventoryTransferDto, userId: string) {
    const merchant = await this.requireMerchant(userId);
    return this.prisma.$transaction(
      async (database) => {
        const transfer = await database.inventoryTransfer.findFirst({
          where: { id, merchantProfileId: merchant.id },
          include: { lines: true },
        });
        if (transfer === null) throw new NotFoundException("Inventory transfer not found");
        if (transfer.status !== "IN_TRANSIT" || transfer.version !== input.expectedVersion)
          throw new ConflictException("Inventory transfer cannot be received");
        if (
          input.lines.length !== transfer.lines.length ||
          new Set(input.lines.map(({ lineId }) => lineId)).size !== transfer.lines.length
        )
          throw new BadRequestException("Every transfer line must be received exactly once");
        let hasVariance = false;
        for (const line of transfer.lines) {
          const receivedInput = input.lines.find(({ lineId }) => lineId === line.id);
          if (receivedInput === undefined) throw new BadRequestException("Unknown transfer line");
          const received = BigInt(receivedInput.receivedQuantity);
          if (received > line.requestedQuantity)
            throw new BadRequestException("Received quantity cannot exceed transferred quantity");
          const variance = received - line.requestedQuantity;
          if (variance !== 0n) hasVariance = true;
          const source = await database.inventoryBalance.findFirst({
            where: {
              merchantProfileId: merchant.id,
              locationId: transfer.sourceLocationId,
              stockKey: line.stockKey,
            },
          });
          if (source === null || source.inTransferQuantity < line.requestedQuantity)
            throw new ConflictException("Source in-transfer stock is inconsistent");
          const sourceChanged = await database.inventoryBalance.updateMany({
            where: { id: source.id, merchantProfileId: merchant.id, version: source.version },
            data: {
              inTransferQuantity: { decrement: line.requestedQuantity },
              version: { increment: 1 },
            },
          });
          if (sourceChanged.count !== 1)
            throw new ConflictException("Source stock was modified during receipt");
          await this.movement(
            database,
            merchant.id,
            transfer,
            line,
            source.id,
            transfer.sourceLocationId,
            "IN_TRANSFER",
            -line.requestedQuantity,
            source.inTransferQuantity - line.requestedQuantity,
            `${input.reason.trim()} · réception transfert`,
            userId,
            "receive-transit",
          );
          if (received > 0n) {
            const destination = await database.inventoryBalance.upsert({
              where: {
                merchantProfileId_locationId_stockKey: {
                  merchantProfileId: merchant.id,
                  locationId: transfer.destinationLocationId,
                  stockKey: line.stockKey,
                },
              },
              create: {
                merchantProfileId: merchant.id,
                locationId: transfer.destinationLocationId,
                catalogItemId: line.catalogItemId,
                catalogVariantId: line.catalogVariantId,
                stockKey: line.stockKey,
              },
              update: {},
            });
            const destinationChanged = await database.inventoryBalance.updateMany({
              where: {
                id: destination.id,
                merchantProfileId: merchant.id,
                version: destination.version,
              },
              data: { availableQuantity: { increment: received }, version: { increment: 1 } },
            });
            if (destinationChanged.count !== 1)
              throw new ConflictException("Destination stock was modified during receipt");
            await this.movement(
              database,
              merchant.id,
              transfer,
              line,
              destination.id,
              transfer.destinationLocationId,
              "AVAILABLE",
              received,
              destination.availableQuantity + received,
              `${input.reason.trim()} · entrée transfert`,
              userId,
              "receive-in",
            );
          }
          await database.inventoryTransferLine.update({
            where: { id: line.id },
            data: {
              receivedQuantity: received,
              varianceQuantity: variance,
              version: { increment: 1 },
            },
          });
        }
        const updated = await database.inventoryTransfer.update({
          where: { id: transfer.id },
          data: {
            status: "RECEIVED",
            receivedByUserId: userId,
            receivedAt: new Date(),
            proofReference: input.proofReference.trim(),
            discrepancyReason: hasVariance ? input.reason.trim() : null,
            version: { increment: 1 },
          },
          include: { lines: true },
        });
        await this.audit(
          database,
          merchant.id,
          userId,
          "merchant.inventory.transfer.receive",
          transfer.publicReference,
          input.reason,
        );
        return this.serializeBigInts(updated);
      },
      { isolationLevel: "Serializable" },
    );
  }

  private async simpleTransition(
    id: string,
    input: TransitionInventoryTransferDto,
    userId: string,
    from: string | string[],
    to: "REQUESTED" | "IN_TRANSIT" | "CANCELLED",
    timestamp: "requestedAt" | "dispatchedAt" | "cancelledAt",
    action: string,
    actor?: "dispatchedByUserId",
  ) {
    const merchant = await this.requireMerchant(userId);
    return this.prisma.$transaction(async (database) => {
      const current = await database.inventoryTransfer.findFirst({
        where: { id, merchantProfileId: merchant.id },
      });
      if (current === null) throw new NotFoundException("Inventory transfer not found");
      const allowed = Array.isArray(from) ? from.includes(current.status) : current.status === from;
      if (!allowed || current.version !== input.expectedVersion)
        throw new ConflictException("Inventory transfer transition is not allowed");
      const updated = await database.inventoryTransfer.update({
        where: { id: current.id },
        data: {
          status: to,
          [timestamp]: new Date(),
          ...(actor === undefined ? {} : { [actor]: userId }),
          version: { increment: 1 },
        },
        include: { lines: true },
      });
      await this.audit(
        database,
        merchant.id,
        userId,
        action,
        current.publicReference,
        input.reason,
      );
      return this.serializeBigInts(updated);
    });
  }

  private movement(
    database: Prisma.TransactionClient,
    merchantId: string,
    transfer: { id: string },
    line: { id: string; catalogItemId: string; catalogVariantId: string | null },
    balanceId: string,
    locationId: string,
    bucket: "AVAILABLE" | "IN_TRANSFER",
    delta: bigint,
    after: bigint,
    reason: string,
    userId: string,
    phase: string,
  ) {
    return database.inventoryMovement.create({
      data: {
        publicReference: `mov_${randomUUID().replaceAll("-", "")}`,
        merchantProfileId: merchantId,
        idempotencyKeyHash: this.hash(`${merchantId}:transfer:${transfer.id}:${line.id}:${phase}`),
        requestHash: this.hash(`${delta.toString()}:${after.toString()}:${reason}`),
        inventoryBalanceId: balanceId,
        locationId,
        catalogItemId: line.catalogItemId,
        catalogVariantId: line.catalogVariantId,
        type: "TRANSFER",
        bucket,
        quantityDelta: delta,
        quantityAfter: after,
        reason,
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
    reason: string,
  ) {
    return database.merchantAudit.create({
      data: {
        merchantProfileId: merchantId,
        actorUserId: userId,
        action,
        reason: reason.trim(),
        newValue: { transferReference: reference },
      },
    });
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
  private hash(value: string) {
    return createHash("sha256").update(value).digest("hex");
  }
  private isPrismaCode(error: unknown, code: string) {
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
