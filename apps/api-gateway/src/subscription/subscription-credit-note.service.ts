import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";

type CreditResolution = "NONE" | "NEXT_INVOICE_CREDIT" | "REFUND_PENDING";

function parseAmount(value: string, field: string): bigint {
  if (!/^\d+$/.test(value))
    throw new ConflictException(`${field} must be a non-negative minor amount`);
  return BigInt(value);
}

function validateCorrectedLines(value: unknown): Prisma.InputJsonValue {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100)
    throw new ConflictException("At least one corrected line is required");
  for (const line of value) {
    if (typeof line !== "object" || line === null || Array.isArray(line))
      throw new ConflictException("Invalid corrected line");
  }
  return value as Prisma.InputJsonValue;
}

/** Creates a separate, amount-reserved correction record for an issued invoice. */
@Injectable()
export class SubscriptionCreditNoteService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.subscriptionCreditNote.findMany({
      include: { invoice: { select: { publicReference: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  async createDraft(
    createdByUserId: string,
    input: {
      invoicePublicReference: string;
      reason: string;
      correctedLines: unknown;
      subtotalAmount: string;
      taxAmount: string;
      totalAmount: string;
      resolution: CreditResolution;
      resolutionReference?: string;
    },
  ) {
    const reason = input.reason.trim();
    if (!reason) throw new ConflictException("Credit note reason is required");
    const subtotalAmount = parseAmount(input.subtotalAmount, "Subtotal");
    const taxAmount = parseAmount(input.taxAmount, "Tax");
    const totalAmount = parseAmount(input.totalAmount, "Total");
    if (totalAmount === 0n || subtotalAmount + taxAmount !== totalAmount)
      throw new ConflictException("Credit note amounts are inconsistent");
    const correctedLines = validateCorrectedLines(input.correctedLines);
    const rawResolutionReference = input.resolutionReference?.trim() ?? "";
    const resolutionReference = rawResolutionReference === "" ? null : rawResolutionReference;
    if (input.resolution === "REFUND_PENDING" && resolutionReference === null)
      throw new ConflictException("A refund reference is required for a pending refund");

    return this.prisma.$transaction(async (database) => {
      await database.$queryRaw`SELECT id FROM subscription_invoices WHERE public_reference = ${input.invoicePublicReference} FOR UPDATE`;
      const invoice = await database.subscriptionInvoice.findFirst({
        where: {
          publicReference: input.invoicePublicReference,
          status: { in: ["ISSUED", "PAID", "OVERDUE", "UNCOLLECTIBLE"] },
        },
        select: { id: true, currencyCode: true, totalAmount: true },
      });
      if (invoice === null) throw new NotFoundException("Issued subscription invoice not found");
      const reserved = await database.subscriptionCreditNote.aggregate({
        where: { invoiceId: invoice.id, status: { in: ["DRAFT", "ISSUED"] } },
        _sum: { totalAmount: true },
      });
      if ((reserved._sum.totalAmount ?? 0n) + totalAmount > invoice.totalAmount)
        throw new ConflictException("Credit amount exceeds the remaining invoice total");
      return database.subscriptionCreditNote.create({
        data: {
          publicReference: `scn_${randomUUID().replaceAll("-", "")}`,
          invoiceId: invoice.id,
          reason,
          correctedLines,
          currencyCode: invoice.currencyCode,
          subtotalAmount,
          taxAmount,
          totalAmount,
          resolution: input.resolution,
          resolutionReference,
          createdByUserId,
        },
      });
    });
  }
}
