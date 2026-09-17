import { ConflictException, Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
@Injectable()
export class TransactionTagService {
  constructor(private readonly prisma: PrismaService) {}
  list(ownerUserId: string) {
    return this.prisma.userTransactionTag.findMany({
      where: { ownerUserId },
      orderBy: { createdAt: "desc" },
      select: { id: true, transactionId: true, tag: true, createdAt: true },
    });
  }
  async add(ownerUserId: string, transactionId: string, tag: string) {
    const normalized = tag.normalize("NFC").trim();
    if (normalized.length === 0 || normalized.length > 80)
      throw new ConflictException("Transaction tag is invalid");
    const tx = await this.prisma.ledgerEntry.findFirst({
      where: {
        transactionId,
        status: "POSTED",
        transaction: { status: "POSTED" },
        account: { wallet: { ownerUserId } },
      },
      select: { transactionId: true },
    });
    if (tx === null) throw new ConflictException("Transaction tag cannot be changed");
    return this.prisma.userTransactionTag.upsert({
      where: { ownerUserId_transactionId_tag: { ownerUserId, transactionId, tag: normalized } },
      create: { ownerUserId, transactionId, tag: normalized },
      update: {},
      select: { id: true, transactionId: true, tag: true, createdAt: true },
    });
  }
  async remove(ownerUserId: string, transactionId: string, tag: string) {
    const normalized = tag.normalize("NFC").trim();
    if (normalized.length === 0) throw new ConflictException("Transaction tag is invalid");
    return this.prisma.userTransactionTag.deleteMany({
      where: { ownerUserId, transactionId, tag: normalized },
    });
  }
}
