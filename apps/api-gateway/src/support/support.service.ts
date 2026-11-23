import { createHash, randomUUID } from "node:crypto";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { AddSupportMessageDto, CreateSupportTicketDto } from "./dto/support.dto.js";
import { normalizeSupportText } from "./support-text.js";

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  // HTTP access is restricted to explicitly granted GLOBAL operator permissions.
  listOperations() {
    return this.prisma.supportTicket.findMany({
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: 100,
    });
  }

  async getOperation(ticketId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: { messages: { where: { visibility: "CUSTOMER" }, orderBy: { createdAt: "asc" } } },
    });
    if (ticket === null) throw new NotFoundException("Support ticket not found");
    return ticket;
  }

  async replyOperation(ticketId: string, input: AddSupportMessageDto, actorUserId: string) {
    const body = normalizeSupportText(input.body, "Message", 1, 2000);
    return this.prisma.$transaction(async (database) => {
      const updated = await database.supportTicket.updateMany({
        where: { id: ticketId, version: input.expectedVersion, status: { not: "CLOSED" } },
        data: { version: { increment: 1 } },
      });
      if (updated.count !== 1)
        throw new ConflictException("Support ticket is closed or was modified concurrently");
      const message = await database.supportMessage.create({
        data: { ticketId, authorUserId: actorUserId, body, visibility: "CUSTOMER" },
      });
      await database.supportAudit.create({
        data: {
          ticketId,
          actorUserId,
          action: "support.operator.reply",
          details: { previousVersion: input.expectedVersion, version: input.expectedVersion + 1 },
        },
      });
      return message;
    });
  }

  async createSelf(input: CreateSupportTicketDto, userId: string) {
    return this.createSelfWithReference(input, userId, `sup_${randomUUID().replaceAll("-", "")}`);
  }

  async createSelfIdempotent(
    input: CreateSupportTicketDto,
    userId: string,
    idempotencyKey: string,
  ) {
    const digest = createHash("sha256")
      .update(`${userId}:${input.productCode}:${input.categoryCode}:${idempotencyKey}`)
      .digest("hex")
      .slice(0, 32);
    const publicReference = `sup_${digest}`;
    try {
      return await this.createSelfWithReference(input, userId, publicReference);
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) throw error;
      const existing = await this.prisma.supportTicket.findFirst({
        where: { publicReference, requesterUserId: userId },
      });
      if (existing === null) throw error;
      const subject = normalizeSupportText(input.subject, "Subject", 3, 150);
      const description = normalizeSupportText(input.description, "Description", 10, 2000);
      if (
        existing.productCode !== input.productCode ||
        existing.categoryCode !== input.categoryCode ||
        existing.subject !== subject ||
        existing.description !== description ||
        existing.priority !== input.priority ||
        existing.correlationId !== (input.correlationId ?? null)
      )
        throw new ConflictException("Idempotency key was already used with another request");
      return existing;
    }
  }

  private async createSelfWithReference(
    input: CreateSupportTicketDto,
    userId: string,
    publicReference: string,
  ) {
    const subject = normalizeSupportText(input.subject, "Subject", 3, 150);
    const description = normalizeSupportText(input.description, "Description", 10, 2000);
    const wallet = await this.prisma.wallet.findFirst({
      where: { ownerUserId: userId, type: "MAIN", status: { not: "CLOSED" } },
      orderBy: { createdAt: "asc" },
      select: { countryCode: true, environment: true },
    });
    if (wallet === null) throw new NotFoundException("Main wallet not found");
    return this.prisma.$transaction(async (database) => {
      const ticket = await database.supportTicket.create({
        data: {
          publicReference,
          requesterUserId: userId,
          productCode: input.productCode,
          categoryCode: input.categoryCode,
          subject,
          description,
          priority: input.priority,
          countryCode: wallet.countryCode,
          environment: wallet.environment,
          ...(input.correlationId === undefined ? {} : { correlationId: input.correlationId }),
        },
      });
      await database.supportMessage.create({
        data: { ticketId: ticket.id, authorUserId: userId, body: ticket.description },
      });
      await database.supportAudit.create({
        data: {
          ticketId: ticket.id,
          actorUserId: userId,
          action: "support.ticket.create",
          details: {
            productCode: ticket.productCode,
            categoryCode: ticket.categoryCode,
            priority: ticket.priority,
          },
        },
      });
      return ticket;
    });
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
  }

  listSelf(userId: string) {
    return this.prisma.supportTicket.findMany({
      where: { requesterUserId: userId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async getSelf(ticketId: string, userId: string) {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, requesterUserId: userId },
      include: { messages: { where: { visibility: "CUSTOMER" }, orderBy: { createdAt: "asc" } } },
    });
    if (ticket === null) throw new NotFoundException("Support ticket not found");
    return ticket;
  }

  async addSelfMessage(
    ticketId: string,
    input: AddSupportMessageDto,
    userId: string,
    key?: string,
  ) {
    const body = normalizeSupportText(input.body, "Message", 1, 2000);
    // A stable UUID lets an acknowledged or interrupted send be recovered without a schema change.
    const digest =
      key === undefined
        ? undefined
        : createHash("sha256")
            .update(JSON.stringify(["support.reply.v1", ticketId, userId, key]))
            .digest("hex");
    const id = digest?.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, "$1-$2-8$3-8$4-$5");
    try {
      return await this.prisma.$transaction(async (database) => {
        const result = await database.supportTicket.updateMany({
          where: {
            id: ticketId,
            requesterUserId: userId,
            version: input.expectedVersion,
            status: { not: "CLOSED" },
          },
          data: { version: { increment: 1 } },
        });
        if (result.count !== 1)
          throw new ConflictException("Support ticket is closed or was modified concurrently");
        const message = await database.supportMessage.create({
          data: { ticketId, authorUserId: userId, body, ...(id === undefined ? {} : { id }) },
        });
        await database.supportAudit.create({
          data: {
            ticketId,
            actorUserId: userId,
            action: "support.message.create",
            details: { previousVersion: input.expectedVersion, version: input.expectedVersion + 1 },
          },
        });
        return message;
      });
    } catch (error) {
      if (
        id === undefined ||
        (!(error instanceof ConflictException) && !this.isUniqueConstraintError(error))
      )
        throw error;
      const stored = await this.prisma.supportMessage.findFirst({
        where: {
          id,
          ticketId,
          authorUserId: userId,
          visibility: "CUSTOMER",
          ticket: { requesterUserId: userId },
        },
      });
      if (stored === null) throw error;
      if (stored.body !== body)
        throw new ConflictException("Idempotency key was already used with another message");
      return stored;
    }
  }
}
