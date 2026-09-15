import { ConflictException, Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
@Injectable()
export class TransactionNoteService {
  constructor(private readonly prisma: PrismaService) {}
  list(ownerUserId: string) {
    return this.prisma.userTransactionNote.findMany({ where: { ownerUserId }, orderBy: { updatedAt: "desc" }, select: { id: true, transactionId: true, body: true, createdAt: true, updatedAt: true } });
  }
  async set(ownerUserId: string, transactionId: string, body: string) {
    const transaction = await this.prisma.ledgerTransaction.findFirst({ where: { id: transactionId, createdByUserId: ownerUserId }, select: { id: true } });
    if (transaction === null) throw new ConflictException("Transaction note cannot be changed");
    return this.prisma.userTransactionNote.upsert({ where: { ownerUserId_transactionId: { ownerUserId, transactionId } }, create: { ownerUserId, transactionId, body: body.trim() }, update: { body: body.trim() }, select: { id: true, transactionId: true, body: true, createdAt: true, updatedAt: true } });
  }
}
