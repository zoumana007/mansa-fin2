import { createHash } from "node:crypto";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../database/prisma.service.js";
import type { CreatePayOperatingContextDto } from "./dto/pay-operating-context.dto.js";

const stableJson = (value: unknown): string =>
  JSON.stringify(value, (_key, item: unknown) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item as Record<string, unknown>).sort(([left], [right]) =>
        left.localeCompare(right),
      ),
    );
  });

const requestHash = (input: CreatePayOperatingContextDto): string =>
  createHash("sha256").update(stableJson(input)).digest("hex");

@Injectable()
export class PayOperatingContextService {
  constructor(private readonly prisma: PrismaService) {}

  list(organizationId: string, environment: string, countryCode?: string) {
    return this.prisma.payOperatingContext.findMany({
      where: { organizationId, environment, ...(countryCode === undefined ? {} : { countryCode }) },
      include: { methodCapabilities: { include: { entitlements: true } } },
      orderBy: [{ countryCode: "asc" }, { currencyCode: "asc" }, { policyVersion: "desc" }],
    });
  }

  async get(contextId: string, organizationId: string, environment: string) {
    const context = await this.prisma.payOperatingContext.findFirst({
      where: { id: contextId, organizationId, environment },
      include: { methodCapabilities: { include: { entitlements: true } } },
    });
    if (context === null) throw new NotFoundException("Operating context not found");
    return context;
  }

  create(
    organizationId: string,
    environment: string,
    input: CreatePayOperatingContextDto,
    userId: string,
  ) {
    const hash = requestHash(input);
    return this.runMutation(async () => {
      const existing = await this.prisma.payOperatingContext.findFirst({
        where: { organizationId, environment, idempotencyKey: input.idempotencyKey },
      });
      if (existing !== null) return this.replay(existing, hash);
      return this.prisma.$transaction(
        async (database) => {
          const organization = await database.organization.findFirst({
            where: { id: organizationId, environment, status: "ACTIVE" },
            select: { id: true },
          });
          if (organization === null) throw new NotFoundException("Organization not found");
          const effectiveFrom = new Date(input.effectiveFrom);
          const effectiveTo = input.effectiveTo === undefined ? null : new Date(input.effectiveTo);
          if (effectiveTo !== null && effectiveTo <= effectiveFrom)
            throw new ConflictException("Operating context dates are invalid");
          const latest = await database.payOperatingContext.findFirst({
            where: {
              organizationId,
              environment,
              countryCode: input.countryCode,
              currencyCode: input.currencyCode,
            },
            orderBy: { policyVersion: "desc" },
            select: { policyVersion: true },
          });
          return database.payOperatingContext.create({
            data: {
              organizationId,
              environment,
              countryCode: input.countryCode,
              currencyCode: input.currencyCode,
              mansaLegalEntityId: input.mansaLegalEntityId,
              merchantLegalEntityId: input.merchantLegalEntityId,
              allowedPaymentMethods: input.allowedPaymentMethods,
              policyVersion: (latest?.policyVersion ?? 0) + 1,
              effectiveFrom,
              effectiveTo,
              idempotencyKey: input.idempotencyKey,
              requestHash: hash,
              createdByUserId: userId,
            },
          });
        },
        { isolationLevel: "Serializable" },
      );
    });
  }

  submit(
    contextId: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transition(contextId, organizationId, environment, "DRAFT", "IN_REVIEW", {
      submittedByUserId: userId,
      lastChangeReason: reason,
    });
  }

  approve(
    contextId: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transition(contextId, organizationId, environment, "IN_REVIEW", "APPROVED", {
      approvedByUserId: userId,
      lastChangeReason: reason,
    });
  }

  activate(
    contextId: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transition(contextId, organizationId, environment, "APPROVED", "ACTIVE", {
      activatedByUserId: userId,
      lastChangeReason: reason,
    });
  }

  suspend(
    contextId: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transition(contextId, organizationId, environment, "ACTIVE", "SUSPENDED", {
      suspendedByUserId: userId,
      lastChangeReason: reason,
    });
  }

  retire(
    contextId: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.runMutation(() =>
      this.prisma.$transaction(
        async (database) => {
          const context = await this.requireContext(
            database,
            contextId,
            organizationId,
            environment,
          );
          if (context.status === "RETIRED") return context;
          return database.payOperatingContext.update({
            where: { id: context.id },
            data: { status: "RETIRED", retiredByUserId: userId, lastChangeReason: reason },
          });
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  private transition(
    contextId: string,
    organizationId: string,
    environment: string,
    expected: "DRAFT" | "IN_REVIEW" | "APPROVED" | "ACTIVE",
    next: "IN_REVIEW" | "APPROVED" | "ACTIVE" | "SUSPENDED",
    actor: Prisma.PayOperatingContextUpdateInput,
  ) {
    return this.runMutation(() =>
      this.prisma.$transaction(
        async (database) => {
          const context = await this.requireContext(
            database,
            contextId,
            organizationId,
            environment,
          );
          if (context.status !== expected)
            throw new ConflictException(`Operating context must be ${expected}`);
          if (
            (next === "APPROVED" || next === "ACTIVE") &&
            (context.createdByUserId === actor.approvedByUserId ||
              context.createdByUserId === actor.activatedByUserId)
          )
            throw new ConflictException("Maker-checker separation is required");
          if (next === "ACTIVE")
            await this.requireTransactionallyReady(
              database,
              context.id,
              context.allowedPaymentMethods,
            );
          return database.payOperatingContext.update({
            where: { id: context.id },
            data: { status: next, ...actor },
          });
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  private async requireTransactionallyReady(
    database: Prisma.TransactionClient,
    contextId: string,
    allowedPaymentMethods: readonly string[],
  ) {
    const now = new Date();
    const capabilities = await database.payMethodCapability.findMany({
      where: { operatingContextId: contextId, enabled: true },
      include: {
        entitlements: {
          where: {
            status: "ACTIVE",
            validFrom: { lte: now },
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
        },
      },
    });
    const ready = capabilities.filter(
      (capability) =>
        capability.countryReady &&
        capability.legalReady &&
        capability.complianceReady &&
        capability.riskReady &&
        capability.pricingReady &&
        capability.providerReady &&
        capability.entitlements.length === 1,
    );
    if (
      ready.length !== allowedPaymentMethods.length ||
      allowedPaymentMethods.some(
        (method) => !ready.some((capability) => capability.method === method),
      )
    )
      throw new ConflictException("Operating context is not transactionally ready");
  }

  private async requireContext(
    database: Prisma.TransactionClient,
    contextId: string,
    organizationId: string,
    environment: string,
  ) {
    const context = await database.payOperatingContext.findFirst({
      where: { id: contextId, organizationId, environment },
    });
    if (context === null) throw new NotFoundException("Operating context not found");
    return context;
  }

  private replay<T extends { requestHash: string | null }>(context: T, hash: string): T {
    if (context.requestHash !== hash)
      throw new ConflictException("Idempotency key was already used with another request");
    return context;
  }

  private async runMutation<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")
        throw new ConflictException("Operating context changed concurrently; retry safely");
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")
        throw new ConflictException("Operating context conflicts with an existing version");
      throw error;
    }
  }
}
