import { ConflictException, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";

const annotationHash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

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
        if (transaction === null) throw new ConflictException("Transaction note cannot be changed");
        const existing = await database.userTransactionNote.findUnique({
          where: { ownerUserId_transactionId: { ownerUserId, transactionId } },
          select: { id: true, transactionId: true, body: true, createdAt: true, updatedAt: true },
        });
        if (existing?.body === normalizedBody) return existing;
        const note = await database.userTransactionNote.upsert({
          where: { ownerUserId_transactionId: { ownerUserId, transactionId } },
          create: { ownerUserId, transactionId, body: normalizedBody },
          update: { body: normalizedBody },
          select: { id: true, transactionId: true, body: true, createdAt: true, updatedAt: true },
        });
        await database.userTransactionAnnotationAudit.create({
          data: {
            ownerUserId,
            transactionId,
            annotationId: note.id,
            annotationType: "NOTE",
            action: existing === null ? "CREATED" : "UPDATED",
            previousValueHash: existing === null ? null : annotationHash(existing.body),
            newValueHash: annotationHash(normalizedBody),
          },
        });
        return note;
      },
      { isolationLevel: "Serializable" },
    );
  }
}
