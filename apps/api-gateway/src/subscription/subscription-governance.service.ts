import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { parseSubscriptionTaxConfiguration } from "./subscription-tax-policy.js";
import {
  hashSubscriptionInvoiceDocument,
  type SubscriptionInvoiceDocumentSnapshot,
} from "./subscription-invoice-document.js";

interface CreatePlanInput {
  ownerType: string;
  ownerReference: string;
  internalCode: string;
  name: string;
  description?: string;
  type:
    | "FREE"
    | "FIXED_RECURRING"
    | "PER_SEAT"
    | "USAGE_BASED"
    | "TIERED_USAGE"
    | "FIXED_PLUS_USAGE"
    | "PREPAID_RECURRING"
    | "CONTRACTUAL"
    | "CUSTOM_ENTERPRISE";
}

interface CreateVersionInput {
  effectiveAt: Date;
  currencyCode: string;
  baseAmount: string;
  billingInterval:
    "DAY" | "WEEK" | "MONTH" | "QUARTER" | "SEMESTER" | "YEAR" | "CUSTOM_DAYS" | "CUSTOM_CALENDAR";
  intervalCount?: number;
  trialDays?: number;
  termsVersion: string;
  taxConfiguration?: unknown;
}

@Injectable()
export class SubscriptionGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  listPlans() {
    return this.prisma.subscriptionPlan.findMany({
      include: {
        countryAvailability: true,
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
  }

  createPlan(input: CreatePlanInput) {
    return this.prisma.subscriptionPlan.create({
      data: {
        publicReference: `spl_${randomUUID().replaceAll("-", "")}`,
        ownerType: input.ownerType.trim(),
        ownerReference: input.ownerReference.trim(),
        internalCode: input.internalCode.trim(),
        name: input.name.trim(),
        description: input.description?.trim() ?? null,
        type: input.type,
      },
    });
  }

  async createVersion(publicReference: string, input: CreateVersionInput) {
    if (!/^\d+$/.test(input.baseAmount) || BigInt(input.baseAmount) < 0n)
      throw new ConflictException("Subscription plan amount is invalid");
    if ((input.intervalCount ?? 1) < 1 || (input.trialDays ?? 0) < 0)
      throw new ConflictException("Subscription plan interval is invalid");
    const taxConfiguration = parseSubscriptionTaxConfiguration(input.taxConfiguration);
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { publicReference } });
    if (plan === null) throw new NotFoundException("Subscription plan not found");
    const latest = await this.prisma.subscriptionPlanVersion.findFirst({
      where: { planId: plan.id },
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true },
    });
    return this.prisma.subscriptionPlanVersion.create({
      data: {
        planId: plan.id,
        versionNumber: (latest?.versionNumber ?? 0) + 1,
        effectiveAt: input.effectiveAt,
        currencyCode: input.currencyCode,
        baseAmount: BigInt(input.baseAmount),
        billingInterval: input.billingInterval,
        intervalCount: input.intervalCount ?? 1,
        trialDays: input.trialDays ?? 0,
        ...(taxConfiguration === null
          ? {}
          : { taxConfiguration: taxConfiguration as unknown as Prisma.InputJsonValue }),
        termsVersion: input.termsVersion.trim(),
      },
    });
  }

  async setCountryAvailability(publicReference: string, countryCode: string, enabled: boolean) {
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { publicReference } });
    if (plan === null) throw new NotFoundException("Subscription plan not found");
    if (enabled && plan.status !== "ACTIVE")
      throw new ConflictException("Only an active plan can be published in a country");
    return this.prisma.subscriptionPlanCountry.upsert({
      where: { planId_countryCode: { planId: plan.id, countryCode } },
      create: { planId: plan.id, countryCode, enabled },
      update: { enabled },
    });
  }

  async activate(publicReference: string) {
    const updated = await this.prisma.subscriptionPlan.updateMany({
      where: { publicReference, status: "DRAFT" },
      data: { status: "ACTIVE" },
    });
    if (updated.count !== 1)
      throw new ConflictException("Only a draft subscription plan can be activated");
    return this.prisma.subscriptionPlan.findUniqueOrThrow({ where: { publicReference } });
  }

  async issueInvoice(publicReference: string) {
    return this.prisma.$transaction(async (database) => {
      // Serialize emission of the same invoice before reading its draft state.
      await database.$queryRaw`SELECT id FROM subscription_invoices WHERE public_reference = ${publicReference} FOR UPDATE`;
      const invoice = await database.subscriptionInvoice.findFirst({
        where: { publicReference, status: "DRAFT" },
        include: {
          subscription: {
            select: {
              subscriberUserId: true,
              countryCode: true,
              planVersion: {
                select: { plan: { select: { ownerType: true, ownerReference: true, name: true } } },
              },
            },
          },
        },
      });
      if (invoice === null)
        throw new ConflictException("Only a draft subscription invoice can be issued");
      if (invoice.legalNumber !== null || invoice.financialDocumentId !== null)
        throw new ConflictException("Draft invoice already has issuance records");
      const issuedAt = new Date();
      const scope = {
        issuerType: invoice.subscription.planVersion.plan.ownerType,
        issuerReference: invoice.subscription.planVersion.plan.ownerReference,
        countryCode: invoice.subscription.countryCode,
        calendarYear: issuedAt.getUTCFullYear(),
      };
      const issuer = await database.subscriptionLegalEntity.findFirst({
        where: {
          ownerType: scope.issuerType,
          ownerReference: scope.issuerReference,
          countryCode: scope.countryCode,
          active: true,
        },
      });
      if (issuer === null)
        throw new ConflictException(
          "An active legal invoice issuer is required before invoice issuance",
        );
      const billingProfile = await database.subscriptionBillingProfile.findFirst({
        where: {
          userId: invoice.subscription.subscriberUserId,
          countryCode: scope.countryCode,
          active: true,
        },
      });
      const sequence = await database.subscriptionInvoiceNumberSequence.upsert({
        where: { issuerType_issuerReference_countryCode_calendarYear: scope },
        create: { ...scope, nextValue: 2 },
        update: { nextValue: { increment: 1 } },
      });
      // The full series identifier distinguishes issuers without lossy slugs.
      const legalNumber = `${scope.countryCode}-${String(scope.calendarYear)}-${sequence.id}-${String(sequence.nextValue - 1).padStart(8, "0")}`;
      const snapshot: SubscriptionInvoiceDocumentSnapshot = {
        legalNumber,
        invoiceReference: invoice.publicReference,
        issuer: {
          type: scope.issuerType,
          reference: scope.issuerReference,
          countryCode: scope.countryCode,
          legalName: issuer.legalName,
          taxIdentifier: issuer.taxIdentifier,
          address: issuer.address as Record<string, unknown>,
          legalMentions: issuer.legalMentions,
        },
        subscriberUserId: invoice.subscription.subscriberUserId,
        customer:
          billingProfile === null
            ? null
            : {
                legalName: billingProfile.legalName,
                taxIdentifier: billingProfile.taxIdentifier,
                address: billingProfile.address as Record<string, unknown>,
              },
        lines: [
          {
            description: invoice.subscription.planVersion.plan.name,
            quantity: "1",
            unitAmount: (invoice.subtotalAmount + invoice.discountAmount).toString(),
            discountAmount: invoice.discountAmount.toString(),
            taxAmount: invoice.taxAmount.toString(),
            totalAmount: invoice.totalAmount.toString(),
          },
        ],
        currencyCode: invoice.currencyCode,
        periodStart: invoice.periodStart.toISOString(),
        periodEnd: invoice.periodEnd.toISOString(),
        subtotalAmount: invoice.subtotalAmount.toString(),
        discountAmount: invoice.discountAmount.toString(),
        taxAmount: invoice.taxAmount.toString(),
        totalAmount: invoice.totalAmount.toString(),
        issuedAt: issuedAt.toISOString(),
      };
      const document = await database.financialDocument.create({
        data: {
          publicReference: `fdoc_${randomUUID().replaceAll("-", "")}`,
          userId: invoice.subscription.subscriberUserId,
          documentType: "SUBSCRIPTION_INVOICE",
          status: "ISSUED",
          countryCode: invoice.subscription.countryCode,
          currencyCode: invoice.currencyCode,
          periodStart: invoice.periodStart,
          periodEnd: invoice.periodEnd,
          issuedAt,
          sourceSnapshotHash: hashSubscriptionInvoiceDocument(snapshot),
          sourceSnapshot: snapshot as unknown as Prisma.InputJsonValue,
        },
      });
      return database.subscriptionInvoice.update({
        where: { id: invoice.id },
        data: { status: "ISSUED", issuedAt, legalNumber, financialDocumentId: document.id },
        include: { financialDocument: true },
      });
    });
  }
}
