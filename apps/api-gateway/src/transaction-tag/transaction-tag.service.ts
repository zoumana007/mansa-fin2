import { ConflictException, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";

const annotationHash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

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
    return this.prisma.$transaction(
      async (database) => {
        const transaction = await database.ledgerEntry.findFirst({
          where: {
            transactionId,
            status: "POSTED",
            transaction: { status: "POSTED" },
            account: { wallet: { ownerUserId } },
          },
          select: { transactionId: true },
        });
        if (transaction === null) throw new ConflictException("Transaction tag cannot be changed");
        const existing = await database.userTransactionTag.findUnique({
          where: { ownerUserId_transactionId_tag: { ownerUserId, transactionId, tag: normalized } },
          select: { id: true, transactionId: true, tag: true, createdAt: true },
        });
        if (existing !== null) return existing;
        const created = await database.userTransactionTag.create({
          data: { ownerUserId, transactionId, tag: normalized },
          select: { id: true, transactionId: true, tag: true, createdAt: true },
        });
        await database.userTransactionAnnotationAudit.create({
          data: {
            ownerUserId,
            transactionId,
            annotationId: created.id,
            annotationType: "TAG",
            action: "CREATED",
            newValueHash: annotationHash(normalized),
          },
        });
        return created;
      },
      { isolationLevel: "Serializable" },
    );
  }
  async remove(ownerUserId: string, transactionId: string, tag: string) {
    const normalized = tag.normalize("NFC").trim();
    if (normalized.length === 0) throw new ConflictException("Transaction tag is invalid");
    return this.prisma.$transaction(
      async (database) => {
        const existing = await database.userTransactionTag.findFirst({
          where: { ownerUserId, transactionId, tag: normalized },
          select: { id: true, tag: true },
        });
        if (existing === null) return { count: 0 };
        const removed = await database.userTransactionTag.deleteMany({
          where: { id: existing.id, ownerUserId, transactionId, tag: normalized },
        });
        if (removed.count !== 1) throw new ConflictException("Transaction tag state changed");
        await database.userTransactionAnnotationAudit.create({
          data: {
            ownerUserId,
            transactionId,
            annotationId: existing.id,
            annotationType: "TAG",
            action: "REMOVED",
            previousValueHash: annotationHash(existing.tag),
          },
        });
        return removed;
      },
      { isolationLevel: "Serializable" },
    );
  }
}
