import { createHash, randomUUID } from "node:crypto";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../database/prisma.service.js";
import { canTransitionPaymentRequest } from "../transaction-engine/payment-request-state-policy.js";
import type { CreatePaymentRequestDto } from "./dto/payment-request.dto.js";
import { PayAccessService } from "./pay-access.service.js";

function requestHash(input: CreatePaymentRequestDto): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.operatorSessionId,
        input.amount,
        input.currencyCode,
        input.countryCode,
        input.correlationId,
        input.expiresAt,
        [...input.acceptedMethods].sort(),
        input.saleId ?? null,
        input.orderId ?? null,
        input.invoiceId ?? null,
      ]),
    )
    .digest("hex");
}

function isCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

@Injectable()
export class PaymentRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PayAccessService,
  ) {}

  async create(
    organizationId: string,
    environment: string,
    input: CreatePaymentRequestDto,
    userId: string,
  ) {
    const hash = requestHash(input);
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const session = await this.access.requireActiveSession(
            database,
            input.operatorSessionId,
            organizationId,
            environment,
            userId,
          );
          const concurrent = await this.findIdempotent(
            database,
            organizationId,
            environment,
            input.idempotencyKey,
          );
          if (concurrent !== null)
            return this.resolveIdempotent(concurrent, hash, userId, session.id, session.storeId);
          const expiresAt = new Date(input.expiresAt);
          if (expiresAt <= new Date() || expiresAt > session.expiresAt)
            throw new ConflictException("Payment request expiry exceeds operator session");
          const now = new Date();
          const [organization, store, operatingContexts] = await Promise.all([
            database.organization.findFirst({
              where: {
                id: organizationId,
                environment,
                status: "ACTIVE",
                merchantProfile: { status: "ACTIVE", kybStatus: "APPROVED" },
              },
            }),
            database.store.findFirst({
              where: { id: session.storeId, organizationId, environment, status: "ACTIVE" },
            }),
            database.payOperatingContext.findMany({
              where: {
                organizationId,
                environment,
                countryCode: input.countryCode,
                currencyCode: input.currencyCode,
                status: "ACTIVE",
                effectiveFrom: { lte: now },
                OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
              },
              include: {
                methodCapabilities: {
                  where: { method: { in: input.acceptedMethods }, enabled: true },
                  include: {
                    entitlements: {
                      where: {
                        organizationId,
                        environment,
                        status: "ACTIVE",
                        validFrom: { lte: now },
                        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
                      },
                    },
                  },
                },
                pricingRules: {
                  where: {
                    method: { in: input.acceptedMethods },
                    status: "ACTIVE",
                    effectiveFrom: { lte: now },
                    OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
                  },
                },
              },
              take: 2,
            }),
          ]);
          const [operatingContext] = operatingContexts;
          if (
            organization === null ||
            store === null ||
            operatingContexts.length !== 1 ||
            operatingContext === undefined ||
            store.countryCode !== input.countryCode
          )
            throw new NotFoundException("Payment request context not found");
          if (
            input.acceptedMethods.some(
              (method) => !operatingContext.allowedPaymentMethods.includes(method),
            )
          )
            throw new ConflictException("Payment method is not enabled by the operating context");
          const methodCapabilities = input.acceptedMethods.map((method) =>
            operatingContext.methodCapabilities.find((capability) => capability.method === method),
          );
          const availableCapabilities = methodCapabilities.flatMap((capability) => {
            const entitlement = capability?.entitlements[0];
            return capability === undefined || entitlement === undefined
              ? []
              : [{ capability, entitlement }];
          });
          if (
            availableCapabilities.length !== input.acceptedMethods.length ||
            methodCapabilities.some(
              (capability) =>
                capability === undefined ||
                !capability.countryReady ||
                !capability.legalReady ||
                !capability.complianceReady ||
                !capability.riskReady ||
                !capability.pricingReady ||
                !capability.providerReady ||
                capability.entitlements.length !== 1,
            )
          )
            throw new ConflictException("Payment capability is not transactionally available");
          const amount = BigInt(input.amount);
          const pricingSnapshot = input.acceptedMethods.map((method) => {
            const rules = operatingContext.pricingRules.filter((rule) => rule.method === method);
            if (rules.length !== 1)
              throw new ConflictException("Payment pricing is not transactionally available");
            const [rule] = rules;
            if (rule === undefined)
              throw new ConflictException("Payment pricing is not transactionally available");
            let feeAmount = rule.fixedFeeAmount + (amount * BigInt(rule.variableFeeBps)) / 10_000n;
            if (rule.minimumFeeAmount !== null && feeAmount < rule.minimumFeeAmount)
              feeAmount = rule.minimumFeeAmount;
            if (rule.maximumFeeAmount !== null && feeAmount > rule.maximumFeeAmount)
              feeAmount = rule.maximumFeeAmount;
            const taxAmount = (feeAmount * BigInt(rule.taxBps)) / 10_000n;
            return {
              ruleId: rule.id,
              version: rule.version,
              method,
              currencyCode: input.currencyCode,
              feeAmount: feeAmount.toString(),
              taxAmount: taxAmount.toString(),
              totalFeeAmount: (feeAmount + taxAmount).toString(),
              commissions: {
                mansa: ((feeAmount * BigInt(rule.mansaCommissionBps)) / 10_000n).toString(),
                merchant: ((feeAmount * BigInt(rule.merchantCommissionBps)) / 10_000n).toString(),
                partner: ((feeAmount * BigInt(rule.partnerCommissionBps)) / 10_000n).toString(),
              },
            };
          });
          const capabilities =
            session.terminalBinding === null ||
            !Array.isArray(session.terminalBinding.terminal.capabilities)
              ? []
              : session.terminalBinding.terminal.capabilities.filter(
                  (value): value is string => typeof value === "string",
                );
          const requiredCapability = {
            CARD_CONTACTLESS: "CONTACTLESS_NFC",
            CARD_CHIP: "EMV_CHIP",
          } as const;
          if (
            availableCapabilities.some(({ capability }) =>
              capability.requiredTerminalCapabilities.some(
                (required) => !capabilities.includes(required),
              ),
            ) ||
            input.acceptedMethods.some(
              (method) =>
                method in requiredCapability &&
                !capabilities.includes(
                  requiredCapability[method as keyof typeof requiredCapability],
                ),
            )
          )
            throw new ConflictException("Payment method is incompatible with the active terminal");
          const terminalId = session.terminalBinding?.terminalId ?? null;
          const created = await database.paymentRequest.create({
            data: {
              publicReference: `preq_${randomUUID().replaceAll("-", "")}`,
              organizationId,
              storeId: session.storeId,
              registerId: session.registerId,
              requestedTerminalId: terminalId,
              actualTerminalId: terminalId,
              terminalBindingId: session.terminalBindingId,
              operatorSessionId: session.id,
              operatingContextId: operatingContext.id,
              operatingContextPolicyVersion: operatingContext.policyVersion,
              methodCapabilitySnapshot: availableCapabilities.map(({ capability }) => ({
                id: capability.id,
                method: capability.method,
                configurationReference: capability.configurationReference,
                configurationVersion: capability.configurationVersion,
              })),
              organizationEntitlementSnapshot: availableCapabilities.map(
                ({ capability, entitlement }) => ({
                  capabilityId: capability.id,
                  entitlementId: entitlement.id,
                  level: entitlement.level,
                  version: entitlement.version,
                }),
              ),
              pricingSnapshot,
              createdByUserId: userId,
              amount,
              currencyCode: input.currencyCode,
              countryCode: input.countryCode,
              environment,
              idempotencyKey: input.idempotencyKey,
              requestHash: hash,
              correlationId: input.correlationId,
              saleId: input.saleId ?? null,
              orderId: input.orderId ?? null,
              invoiceId: input.invoiceId ?? null,
              acceptedMethods: input.acceptedMethods,
              mansaLegalEntityId: operatingContext.mansaLegalEntityId,
              merchantLegalEntityId: operatingContext.merchantLegalEntityId,
              expiresAt,
            },
          });
          await database.payFoundationAudit.create({
            data: {
              organizationId,
              environment,
              actorUserId: userId,
              action: "pay.payment_request.create",
              targetType: "PaymentRequest",
              targetId: created.id,
              correlationId: input.correlationId,
              newValue: {
                status: created.status,
                operatorSessionId: session.id,
                requestHash: hash,
              },
            },
          });
          return this.serialize(created);
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isCode(error, "P2034"))
        throw new ConflictException("Payment request was modified concurrently; retry safely");
      if (!isCode(error, "P2002")) throw error;
      const session = await this.access.requireActiveSession(
        this.prisma,
        input.operatorSessionId,
        organizationId,
        environment,
        userId,
      );
      const concurrent = await this.findIdempotent(
        this.prisma,
        organizationId,
        environment,
        input.idempotencyKey,
      );
      if (concurrent === null) throw error;
      return this.resolveIdempotent(concurrent, hash, userId, session.id, session.storeId);
    }
  }

  async listSelf(organizationId: string, environment: string, sessionId: string, userId: string) {
    const session = await this.access.requireActiveSession(
      this.prisma,
      sessionId,
      organizationId,
      environment,
      userId,
    );
    const items = await this.prisma.paymentRequest.findMany({
      where: { organizationId, environment, createdByUserId: userId, storeId: session.storeId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return items.map((item) => this.serialize(item));
  }

  async getSelf(
    id: string,
    organizationId: string,
    environment: string,
    sessionId: string,
    userId: string,
  ) {
    const session = await this.access.requireActiveSession(
      this.prisma,
      sessionId,
      organizationId,
      environment,
      userId,
    );
    const item = await this.prisma.paymentRequest.findFirst({
      where: { id, organizationId, environment, createdByUserId: userId, storeId: session.storeId },
    });
    if (item === null) throw new NotFoundException("Payment request not found");
    return this.serialize(item);
  }

  async cancel(
    id: string,
    organizationId: string,
    environment: string,
    sessionId: string,
    reason: string,
    userId: string,
  ) {
    try {
      return await this.prisma.$transaction(
        async (database) => {
          const session = await this.access.requireActiveSession(
            database,
            sessionId,
            organizationId,
            environment,
            userId,
          );
          const item = await database.paymentRequest.findFirst({
            where: {
              id,
              organizationId,
              environment,
              createdByUserId: userId,
              storeId: session.storeId,
            },
          });
          if (item === null) throw new NotFoundException("Payment request not found");
          if (item.status === "CANCELLED") return this.serialize(item);
          const now = new Date();
          const target = item.expiresAt <= now ? "EXPIRED" : "CANCELLED";
          if (!canTransitionPaymentRequest(item.status, target))
            throw new ConflictException("Payment request cannot be cancelled");
          const changed = await database.paymentRequest.updateMany({
            where: { id: item.id, status: item.status, version: item.version },
            data: {
              status: target,
              ...(target === "CANCELLED" ? { completedAt: now } : {}),
              version: { increment: 1 },
            },
          });
          if (changed.count !== 1)
            throw new ConflictException("Payment request was modified concurrently; retry safely");
          const updated = await database.paymentRequest.findUnique({ where: { id: item.id } });
          if (updated === null) throw new NotFoundException("Payment request not found");
          await database.payFoundationAudit.create({
            data: {
              organizationId,
              environment,
              actorUserId: userId,
              action:
                target === "CANCELLED"
                  ? "pay.payment_request.cancel"
                  : "pay.payment_request.expire",
              targetType: "PaymentRequest",
              targetId: item.id,
              reason,
              correlationId: item.correlationId,
              previousValue: { status: item.status },
              newValue: { status: target },
            },
          });
          return this.serialize(updated);
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (isCode(error, "P2034"))
        throw new ConflictException("Payment request was modified concurrently; retry safely");
      throw error;
    }
  }

  private findIdempotent(
    database: Prisma.TransactionClient | PrismaService,
    organizationId: string,
    environment: string,
    idempotencyKey: string,
  ) {
    return database.paymentRequest.findUnique({
      where: {
        organizationId_environment_idempotencyKey: { organizationId, environment, idempotencyKey },
      },
    });
  }

  private resolveIdempotent<
    T extends {
      createdByUserId: string;
      operatorSessionId: string | null;
      storeId: string;
      requestHash: string;
      amount: bigint;
    },
  >(item: T, hash: string, userId: string, sessionId: string, storeId: string) {
    if (
      item.createdByUserId !== userId ||
      item.operatorSessionId !== sessionId ||
      item.storeId !== storeId
    )
      throw new NotFoundException("Payment request not found");
    if (item.requestHash !== hash)
      throw new ConflictException("Idempotency key was already used with another request");
    return this.serialize(item);
  }

  private serialize<T extends { amount: bigint }>(item: T) {
    return { ...item, amount: item.amount.toString() };
  }
}
