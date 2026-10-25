import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";

const documentSelection = {
  id: true,
  publicReference: true,
  documentType: true,
  status: true,
  countryCode: true,
  currencyCode: true,
  periodStart: true,
  periodEnd: true,
  createdAt: true,
  issuedAt: true,
  voidedAt: true,
  subscriptionInvoice: {
    select: { publicReference: true },
  },
  versions: {
    orderBy: { versionNumber: "desc" as const },
    take: 1,
    select: {
      versionNumber: true,
      templateVersion: true,
      locale: true,
      contentHash: true,
      generatedAt: true,
    },
  },
} as const;

@Injectable()
export class FinancialDocumentService {
  constructor(private readonly prisma: PrismaService) {}

  listSelf(userId: string) {
    return this.prisma.financialDocument.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: documentSelection,
    });
  }

  async listSelfPage(userId: string, cursor?: string) {
    if (
      cursor !== undefined &&
      (typeof cursor !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cursor))
    )
      throw new BadRequestException("Invalid document cursor");
    const anchor =
      cursor === undefined
        ? null
        : await this.prisma.financialDocument.findFirst({
            where: { id: cursor, userId },
            select: { id: true },
          });
    if (cursor !== undefined && anchor === null)
      throw new NotFoundException("Document cursor unavailable");
    const rows = await this.prisma.financialDocument.findMany({
      where: { userId },
      // Resolve ordering inside PostgreSQL: JS Date would truncate timestamptz(6).
      ...(anchor === null ? {} : { cursor: { id: anchor.id }, skip: 1 }),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 51,
      select: documentSelection,
    });
    const documents = rows.slice(0, 50);
    return { documents, nextCursor: rows.length > 50 ? (documents.at(-1)?.id ?? null) : null };
  }

  async getSelf(documentId: string, userId: string) {
    const document = await this.prisma.financialDocument.findFirst({
      where: { id: documentId, userId },
      select: documentSelection,
    });
    if (document === null) throw new NotFoundException("Financial document not found");
    return document;
  }
}
