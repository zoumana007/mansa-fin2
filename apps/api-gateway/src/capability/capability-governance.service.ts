import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class CapabilityGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  async listDefinitions() {
    return this.prisma.capabilityDefinition.findMany({
      orderBy: [{ domain: "asc" }, { key: "asc" }],
      select: {
        criticality: true,
        defaultBackendEnabled: true,
        defaultClientMessage: true,
        defaultClientPresentation: true,
        defaultMode: true,
        defaultVisible: true,
        description: true,
        domain: true,
        key: true,
        status: true,
      },
    });
  }

  async listRules(capabilityKey?: string) {
    return this.prisma.capabilityRule.findMany({
      ...(capabilityKey === undefined ? {} : { where: { capability: { key: capabilityKey } } }),
      orderBy: [{ createdAt: "desc" }],
      select: {
        capability: { select: { key: true } },
        clientMessage: true,
        clientPresentation: true,
        configVersion: true,
        createdAt: true,
        id: true,
        mode: true,
        status: true,
        version: true,
        visible: true,
      },
    });
  }

  async createDraft(
    capabilityKey: string,
    actorUserId: string,
    reason: string,
    copyFromRuleId?: string,
  ) {
    return this.prisma.$transaction(async (database) => {
      const definition = await database.capabilityDefinition.findUnique({
        where: { key: capabilityKey },
      });
      if (definition === null) throw new NotFoundException("Capability definition not found");
      const existingRules = await database.capabilityRule.findMany({
        where: { capabilityId: definition.id },
        orderBy: [{ version: "desc" }],
      });
      const source =
        copyFromRuleId === undefined
          ? undefined
          : existingRules.find((rule) => rule.id === copyFromRuleId && rule.status === "PUBLISHED");
      if (copyFromRuleId !== undefined && source === undefined) {
        throw new ConflictException(
          "A draft can only copy a published rule of the selected capability",
        );
      }
      const version = (existingRules[0]?.version ?? 0) + 1;
      const configVersion = Math.max(0, ...existingRules.map((rule) => rule.configVersion)) + 1;
      const draft = await database.capabilityRule.create({
        data: {
          backendEnabled: source?.backendEnabled ?? definition.defaultBackendEnabled,
          capabilityId: definition.id,
          clientMessage: source?.clientMessage ?? definition.defaultClientMessage,
          clientPresentation: source?.clientPresentation ?? definition.defaultClientPresentation,
          complianceReady: source?.complianceReady ?? false,
          configVersion,
          countryCode: source?.countryCode ?? null,
          createdByUserId: actorUserId,
          environment: source?.environment ?? null,
          legalReady: source?.legalReady ?? false,
          mode: source?.mode ?? definition.defaultMode,
          newOperationsEnabled:
            source?.newOperationsEnabled ?? definition.defaultNewOperationsEnabled,
          partnerReady: source?.partnerReady ?? false,
          partnerReference: source?.partnerReference ?? null,
          pricingReady: source?.pricingReady ?? false,
          priority: source?.priority ?? 0,
          reasonCode: source?.reasonCode ?? "ADMIN_DISABLED",
          riskReady: source?.riskReady ?? false,
          servicingEnabled: source?.servicingEnabled ?? definition.defaultServicingEnabled,
          surface: source?.surface ?? null,
          version,
          visible: source?.visible ?? definition.defaultVisible,
        },
      });
      await database.accessAudit.create({
        data: {
          actorUserId,
          action: "capability.rule.draft.created",
          details: { capabilityKey, copiedFromRuleId: source?.id ?? null, version },
          reason,
          targetId: draft.id,
          targetType: "capability_rule",
        },
      });
      return draft;
    });
  }

  async submit(ruleId: string, actorUserId: string, reason: string) {
    return this.transition(ruleId, "DRAFT", "REVIEW", actorUserId, reason, {
      createdByUserId: actorUserId,
    });
  }

  async updatePresentation(
    ruleId: string,
    actorUserId: string,
    input: {
      clientMessage?: string;
      clientPresentation: "STANDARD" | "COMING_SOON" | "UNAVAILABLE" | "CUSTOM_MESSAGE";
      reason: string;
    },
  ) {
    const clientMessage =
      input.clientPresentation === "CUSTOM_MESSAGE" ? input.clientMessage?.trim() : undefined;
    if (
      input.clientPresentation === "CUSTOM_MESSAGE" &&
      (clientMessage === undefined || clientMessage.length === 0)
    ) {
      throw new BadRequestException(
        "A customer message is required for CUSTOM_MESSAGE presentation",
      );
    }
    return this.prisma.$transaction(async (database) => {
      const updated = await database.capabilityRule.updateMany({
        where: { id: ruleId, status: "DRAFT" },
        data: {
          clientMessage: clientMessage ?? null,
          clientPresentation: input.clientPresentation,
        },
      });
      if (updated.count !== 1)
        throw new ConflictException("Only a draft capability rule can be updated");
      await database.accessAudit.create({
        data: {
          actorUserId,
          action: "capability.rule.presentation.updated",
          details: {
            clientPresentation: input.clientPresentation,
            hasClientMessage: clientMessage !== undefined,
          },
          reason: input.reason,
          targetId: ruleId,
          targetType: "capability_rule",
        },
      });
      const rule = await database.capabilityRule.findUnique({ where: { id: ruleId } });
      if (rule === null) throw new NotFoundException("Capability rule not found");
      return rule;
    });
  }

  async approve(ruleId: string, actorUserId: string, reason: string) {
    const rule = await this.requireRule(ruleId);
    if (rule.createdByUserId === actorUserId)
      throw new ConflictException("Rule maker cannot approve it");
    return this.transition(ruleId, "REVIEW", "APPROVED", actorUserId, reason, {
      approvedByUserId: actorUserId,
    });
  }

  async publish(ruleId: string, actorUserId: string, reason: string) {
    const rule = await this.requireRule(ruleId);
    if (rule.approvedByUserId === actorUserId || rule.createdByUserId === actorUserId)
      throw new ConflictException("Rule maker or approver cannot publish it");
    return this.transition(ruleId, "APPROVED", "PUBLISHED", actorUserId, reason, {
      publishedAt: new Date(),
    });
  }

  private async transition(
    ruleId: string,
    from: "DRAFT" | "REVIEW" | "APPROVED",
    to: "REVIEW" | "APPROVED" | "PUBLISHED",
    actorUserId: string,
    reason: string,
    data: Record<string, unknown>,
  ) {
    const result = await this.prisma.$transaction(async (database) => {
      const updated = await database.capabilityRule.updateMany({
        where: { id: ruleId, status: from },
        data: { status: to, ...data },
      });
      if (updated.count !== 1)
        throw new ConflictException("Capability rule changed or is not ready");
      await database.accessAudit.create({
        data: {
          actorUserId,
          action: `capability.rule.${to.toLowerCase()}`,
          targetType: "capability_rule",
          targetId: ruleId,
          reason,
        },
      });
      return database.capabilityRule.findUnique({ where: { id: ruleId } });
    });
    if (result === null) throw new NotFoundException("Capability rule not found");
    return result;
  }

  private async requireRule(ruleId: string) {
    const rule = await this.prisma.capabilityRule.findUnique({ where: { id: ruleId } });
    if (rule === null) throw new NotFoundException("Capability rule not found");
    return rule;
  }
}
