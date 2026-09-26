import { Injectable, NotFoundException } from "@nestjs/common";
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

  async getSelf(documentId: string, userId: string) {
    const document = await this.prisma.financialDocument.findFirst({
      where: { id: documentId, userId },
      select: documentSelection,
    });
    if (document === null) throw new NotFoundException("Financial document not found");
    return document;
  }
}
