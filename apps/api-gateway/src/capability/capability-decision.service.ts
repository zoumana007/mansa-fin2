import { Injectable } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import {
  resolveCapabilityDecision,
  type CapabilityDecision,
  type CapabilityEvaluationContext,
} from "./capability-decision.js";

/**
 * Local development must exercise the Client journeys before Mansa Control is
 * configured. This list is deliberately narrow and never overrides a
 * published Control decision. Production continues to fail closed.
 */
const localClientDevelopmentCapabilities = new Set([
  "budgets",
  "cards",
  "expenseSharing",
  "mansaPlus",
  "paymentRequests",
  "payments",
  "projects",
  "projectCalculator",
  "projectChecklist",
  "projectDeadlines",
  "purchasePlanner",
  "qrPayments",
  "savingsVaults",
  "scheduledTransfers",
  "services",
  "spendingAnalysis",
  "transfers",
]);

function localDevelopmentDecision(capabilityKey: string, decision: CapabilityDecision) {
  if (
    process.env.NODE_ENV !== "development" ||
    decision.reasonCode !== "CONFIG_UNAVAILABLE" ||
    !localClientDevelopmentCapabilities.has(capabilityKey)
  )
    return decision;
  return {
    allowed: true,
    backendEnabled: true,
    clientMessage: null,
    clientPresentation: "STANDARD" as const,
    configVersion: null,
    mode: "ENABLED" as const,
    newOperationsEnabled: true,
    reasonCode: "LOCAL_DEVELOPMENT_DEFAULT",
    servicingEnabled: true,
    visible: true,
  };
}

@Injectable()
export class CapabilityDecisionService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluate(context: CapabilityEvaluationContext) {
    const definition = await this.prisma.capabilityDefinition.findFirst({
      where: { key: context.capabilityKey, status: "PUBLISHED" },
      include: { rules: { where: { status: "PUBLISHED" } } },
    });
    const decision = resolveCapabilityDecision(definition, context);
    return context.environment === "DEVELOPMENT" && context.surface === "CLIENT"
      ? localDevelopmentDecision(context.capabilityKey, decision)
      : decision;
  }

  async evaluateForClient(userId: string, capabilityKey: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });
    const decision = await this.evaluate({
      capabilityKey,
      environment: "DEVELOPMENT",
      surface: "CLIENT",
      ...(user?.countryCode === null || user?.countryCode === undefined
        ? {}
        : { countryCode: user.countryCode }),
    });
    return decision;
  }
}
