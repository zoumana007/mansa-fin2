import { createHash } from "node:crypto";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type {
  ConfigurePayMethodCapabilityDto,
  CreatePayEntitlementDto,
} from "./dto/pay-capability.dto.js";

const hashEntitlement = (input: CreatePayEntitlementDto): string =>
  createHash("sha256")
    .update(JSON.stringify(input, Object.keys(input).sort()))
    .digest("hex");

@Injectable()
export class PayCapabilityService {
  constructor(private readonly prisma: PrismaService) {}

  configureCapability(
    contextId: string,
    organizationId: string,
    environment: string,
    input: ConfigurePayMethodCapabilityDto,
    userId: string,
  ) {
    return this.runMutation(() =>
      this.prisma.$transaction(
        async (database) => {
          const context = await database.payOperatingContext.findFirst({
            where: { id: contextId, organizationId, environment },
          });
          if (context === null) throw new NotFoundException("Operating context not found");
          if (context.status !== "DRAFT")
            throw new ConflictException("Capabilities can only be configured on a draft context");
          if (!context.allowedPaymentMethods.includes(input.method))
            throw new ConflictException("Payment method is not allowed by the operating context");
          const previous = await database.payMethodCapability.findUnique({
            where: {
              operatingContextId_method: { operatingContextId: context.id, method: input.method },
            },
          });
          const capability = await database.payMethodCapability.upsert({
            where: {
              operatingContextId_method: { operatingContextId: context.id, method: input.method },
            },
            create: {
              operatingContextId: context.id,
              organizationId,
              environment,
              method: input.method,
              enabled: input.enabled,
              countryReady: input.countryReady,
              legalReady: input.legalReady,
              complianceReady: input.complianceReady,
              riskReady: input.riskReady,
              pricingReady: input.pricingReady,
              providerReady: input.providerReady,
              requiresTerminal: input.requiresTerminal,
              requiredTerminalCapabilities: input.requiredTerminalCapabilities,
              qrSchemeReference: input.qrSchemeReference ?? null,
              acquirerReference: input.acquirerReference ?? null,
              mobileMoneyProviderReference: input.mobileMoneyProviderReference ?? null,
              configurationReference: input.configurationReference,
              configurationVersion: input.configurationVersion,
            },
            update: {
              enabled: input.enabled,
              countryReady: input.countryReady,
              legalReady: input.legalReady,
              complianceReady: input.complianceReady,
              riskReady: input.riskReady,
              pricingReady: input.pricingReady,
              providerReady: input.providerReady,
              requiresTerminal: input.requiresTerminal,
              requiredTerminalCapabilities: input.requiredTerminalCapabilities,
              qrSchemeReference: input.qrSchemeReference ?? null,
              acquirerReference: input.acquirerReference ?? null,
              mobileMoneyProviderReference: input.mobileMoneyProviderReference ?? null,
              configurationReference: input.configurationReference,
              configurationVersion: input.configurationVersion,
            },
          });
          await database.payFoundationAudit.create({
            data: {
              organizationId,
              environment,
              actorUserId: userId,
              action: "pay.method_capability.configure",
              targetType: "PayMethodCapability",
              targetId: capability.id,
              ...(previous === null
                ? {}
                : {
                    previousValue: {
                      method: previous.method,
                      enabled: previous.enabled,
                      configurationReference: previous.configurationReference,
                      configurationVersion: previous.configurationVersion,
                    },
                  }),
              newValue: {
                method: capability.method,
                enabled: capability.enabled,
                configurationReference: capability.configurationReference,
                configurationVersion: capability.configurationVersion,
              },
              reason: input.reason,
            },
          });
          return capability;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  createEntitlement(
    capabilityId: string,
    organizationId: string,
    environment: string,
    input: CreatePayEntitlementDto,
    userId: string,
  ) {
    const requestHash = hashEntitlement(input);
    return this.runMutation(async () => {
      const replay = await this.prisma.payOrganizationEntitlement.findFirst({
        where: { organizationId, environment, idempotencyKey: input.idempotencyKey },
      });
      if (replay !== null) {
        if (replay.requestHash !== requestHash)
          throw new ConflictException("Idempotency key was already used with another request");
        return replay;
      }
      return this.prisma.$transaction(
        async (database) => {
          const capability = await database.payMethodCapability.findFirst({
            where: { id: capabilityId, organizationId, environment },
            include: { operatingContext: { select: { status: true } } },
          });
          if (capability === null) throw new NotFoundException("Payment capability not found");
          if (capability.operatingContext.status === "RETIRED")
            throw new ConflictException("Payment capability is retired");
          const validFrom = new Date(input.validFrom);
          const expiresAt = input.expiresAt === undefined ? null : new Date(input.expiresAt);
          if (expiresAt !== null && expiresAt <= validFrom)
            throw new ConflictException("Entitlement dates are invalid");
          const latest = await database.payOrganizationEntitlement.findFirst({
            where: { organizationId, environment, methodCapabilityId: capability.id },
            orderBy: { version: "desc" },
            select: { version: true },
          });
          return database.payOrganizationEntitlement.create({
            data: {
              organizationId,
              environment,
              methodCapabilityId: capability.id,
              level: input.level,
              validFrom,
              expiresAt,
              reason: input.reason,
              createdByUserId: userId,
              version: (latest?.version ?? 0) + 1,
              idempotencyKey: input.idempotencyKey,
              requestHash,
            },
          });
        },
        { isolationLevel: "Serializable" },
      );
    });
  }

  approveEntitlement(
    id: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transitionEntitlement(
      id,
      organizationId,
      environment,
      "DRAFT",
      "APPROVED",
      reason,
      userId,
    );
  }

  activateEntitlement(
    id: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transitionEntitlement(
      id,
      organizationId,
      environment,
      "APPROVED",
      "ACTIVE",
      reason,
      userId,
    );
  }

  suspendEntitlement(
    id: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transitionEntitlement(
      id,
      organizationId,
      environment,
      "ACTIVE",
      "SUSPENDED",
      reason,
      userId,
    );
  }

  retireEntitlement(
    id: string,
    organizationId: string,
    environment: string,
    reason: string,
    userId: string,
  ) {
    return this.transitionEntitlement(
      id,
      organizationId,
      environment,
      undefined,
      "RETIRED",
      reason,
      userId,
    );
  }

  private transitionEntitlement(
    id: string,
    organizationId: string,
    environment: string,
    expected: "DRAFT" | "APPROVED" | "ACTIVE" | undefined,
    next: "APPROVED" | "ACTIVE" | "SUSPENDED" | "RETIRED",
    reason: string,
    userId: string,
  ) {
    return this.runMutation(() =>
      this.prisma.$transaction(
        async (database) => {
          const entitlement = await database.payOrganizationEntitlement.findFirst({
            where: { id, organizationId, environment },
          });
          if (entitlement === null) throw new NotFoundException("Entitlement not found");
          if (entitlement.status === "RETIRED") return entitlement;
          if (expected !== undefined && entitlement.status !== expected)
            throw new ConflictException(`Entitlement must be ${expected}`);
          if ((next === "APPROVED" || next === "ACTIVE") && entitlement.createdByUserId === userId)
            throw new ConflictException("Maker-checker separation is required");
          return database.payOrganizationEntitlement.update({
            where: { id: entitlement.id },
            data: {
              status: next,
              reason,
              ...(next === "APPROVED" ? { approvedByUserId: userId } : {}),
              ...(next === "ACTIVE" ? { activatedByUserId: userId } : {}),
            },
          });
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  private async runMutation<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")
        throw new ConflictException("Pay capability changed concurrently; retry safely");
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")
        throw new ConflictException("Pay capability conflicts with an existing version");
      throw error;
    }
  }
}
