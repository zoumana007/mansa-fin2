import { randomUUID } from "node:crypto";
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
          publicReference: `sup_${randomUUID().replaceAll("-", "")}`,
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

  async addSelfMessage(ticketId: string, input: AddSupportMessageDto, userId: string) {
    const body = normalizeSupportText(input.body, "Message", 1, 2000);
    return this.prisma.$transaction(async (database) => {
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
        data: { ticketId, authorUserId: userId, body },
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
  }
}
