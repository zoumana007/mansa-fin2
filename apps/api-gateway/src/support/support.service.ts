import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { AddSupportMessageDto, CreateSupportTicketDto } from "./dto/support.dto.js";

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  async createSelf(input: CreateSupportTicketDto, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });
    if (user === null) throw new NotFoundException("User not found");
    if (user.countryCode !== null && user.countryCode !== input.countryCode)
      throw new BadRequestException("Support country must match user country");
    return this.prisma.$transaction(async (database) => {
      const ticket = await database.supportTicket.create({
        data: {
          publicReference: `sup_${randomUUID().replaceAll("-", "")}`,
          requesterUserId: userId,
          productCode: input.productCode,
          categoryCode: input.categoryCode,
          subject: input.subject.trim(),
          description: input.description.trim(),
          priority: input.priority,
          countryCode: input.countryCode,
          environment: input.environment,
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
        data: { ticketId, authorUserId: userId, body: input.body.trim() },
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
