import { ConflictException, Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
@Injectable()
export class TransactionNoteService {
  constructor(private readonly prisma: PrismaService) {}
  list(ownerUserId: string) {
    return this.prisma.userTransactionNote.findMany({
      where: { ownerUserId },
      orderBy: { updatedAt: "desc" },
      select: { id: true, transactionId: true, body: true, createdAt: true, updatedAt: true },
    });
  }
  async set(ownerUserId: string, transactionId: string, body: string) {
    const normalizedBody = body.normalize("NFC").trim();
    if (normalizedBody.length === 0 || normalizedBody.length > 1000)
      throw new ConflictException("Transaction note is invalid");
    const transaction = await this.prisma.ledgerEntry.findFirst({
      where: {
        transactionId,
        status: "POSTED",
        transaction: { status: "POSTED" },
        account: { wallet: { ownerUserId } },
      },
      select: { transactionId: true },
    });
    if (transaction === null) throw new ConflictException("Transaction note cannot be changed");
    return this.prisma.userTransactionNote.upsert({
      where: { ownerUserId_transactionId: { ownerUserId, transactionId } },
      create: { ownerUserId, transactionId, body: normalizedBody },
      update: { body: normalizedBody },
      select: { id: true, transactionId: true, body: true, createdAt: true, updatedAt: true },
    });
  }
}
