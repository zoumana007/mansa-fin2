import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";

import { PrismaService } from "../database/prisma.service.js";

export interface LoyaltyRewardRuleDraftInput {
  code: string;
  conditions: unknown;
  formula: unknown;
  maximumPoints?: string | null;
  priority: number;
  stackable: boolean;
  validFrom?: Date | null;
  validUntil?: Date | null;
}

@Injectable()
export class LoyaltyRuleGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  list(programId: string) {
    return this.prisma.loyaltyRewardRule.findMany({
      where: { programId },
      orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
      include: {
        versions: {
          orderBy: { version: "desc" },
          select: {
            createdAt: true,
            id: true,
            status: true,
            validFrom: true,
            validUntil: true,
            version: true,
          },
        },
      },
    });
  }

  async createDraft(
    programId: string,
    input: LoyaltyRewardRuleDraftInput,
    actorUserId: string,
    reason: string,
  ) {
    const data = this.data(input);
    return this.prisma.$transaction(async (database) => {
      await this.requireProgram(database, programId);
      const rule = await database.loyaltyRewardRule.create({
        data: {
          code: data.code,
          createdByUserId: actorUserId,
          priority: data.priority,
          programId,
          stackable: data.stackable,
        },
      });
      const version = await database.loyaltyRewardRuleVersion.create({
        data: {
          ...data.version,
          createdByUserId: actorUserId,
          reason,
          ruleId: rule.id,
          version: 1,
        },
      });
      await this.audit(database, programId, actorUserId, "loyalty.rule.draft.created", reason, {
        ruleId: rule.id,
        versionId: version.id,
      });
      return { rule, version };
    });
  }

  async createNextDraft(
    ruleId: string,
    input: LoyaltyRewardRuleDraftInput,
    actorUserId: string,
    reason: string,
  ) {
    const data = this.data(input);
    return this.prisma.$transaction(async (database) => {
      const rule = await this.requireRule(database, ruleId);
      if (rule.status === "ARCHIVED")
        throw new ConflictException("Archived loyalty rule cannot receive a version");
      const latest = await database.loyaltyRewardRuleVersion.findFirst({
        where: { ruleId },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const version = await database.loyaltyRewardRuleVersion.create({
        data: {
          ...data.version,
          createdByUserId: actorUserId,
          reason,
          ruleId,
          version: (latest?.version ?? 0) + 1,
        },
      });
      await database.loyaltyRewardRule.update({
        where: { id: ruleId },
        data: { priority: data.priority, stackable: data.stackable },
      });
      await this.audit(
        database,
        rule.programId,
        actorUserId,
        "loyalty.rule.version.draft.created",
        reason,
        { ruleId, versionId: version.id },
      );
      return version;
    });
  }

  async submit(versionId: string, actorUserId: string, reason: string) {
    return this.transition(versionId, "DRAFT", "REVIEW", actorUserId, reason, "submitted");
  }

  async review(versionId: string, actorUserId: string, reason: string) {
    const version = await this.requireVersion(this.prisma, versionId);
    if (version.createdByUserId === actorUserId)
      throw new ConflictException("Rule maker cannot review its own version");
    return this.transition(versionId, "REVIEW", "SCHEDULED", actorUserId, reason, "reviewed", {
      reviewedByUserId: actorUserId,
    });
  }

  async activate(versionId: string, actorUserId: string, reason: string) {
    const version = await this.requireVersion(this.prisma, versionId);
    if (version.createdByUserId === actorUserId)
      throw new ConflictException("Rule maker cannot activate its own version");
    if (version.validFrom !== null && version.validFrom > new Date())
      throw new ConflictException("Rule version is not yet effective");
    return this.prisma.$transaction(async (database) => {
      const current = await this.requireVersion(database, versionId);
      const program = await this.requireProgram(database, current.rule.programId);
      if (program.status !== "ACTIVE")
        throw new ConflictException("Only rules of an active program can be activated");
      const changed = await database.loyaltyRewardRuleVersion.updateMany({
        where: { id: versionId, status: "SCHEDULED" },
        data: { status: "ACTIVE" },
      });
      if (changed.count !== 1)
        throw new ConflictException("Rule version changed before activation");
      await database.loyaltyRewardRuleVersion.updateMany({
        where: { ruleId: current.ruleId, id: { not: versionId }, status: "ACTIVE" },
        data: { status: "PAUSED" },
      });
      await database.loyaltyRewardRule.update({
        where: { id: current.ruleId },
        data: { status: "ACTIVE" },
      });
      await this.audit(database, program.id, actorUserId, "loyalty.rule.activated", reason, {
        ruleId: current.ruleId,
        versionId,
      });
      return this.requireVersion(database, versionId);
    });
  }

  async pause(ruleId: string, actorUserId: string, reason: string) {
    return this.prisma.$transaction(async (database) => {
      const rule = await this.requireRule(database, ruleId);
      if (rule.status !== "ACTIVE" && rule.status !== "SCHEDULED")
        throw new ConflictException("Only active or scheduled rules can be paused");
      await database.loyaltyRewardRule.update({
        where: { id: ruleId },
        data: { status: "PAUSED" },
      });
      await database.loyaltyRewardRuleVersion.updateMany({
        where: { ruleId, status: { in: ["ACTIVE", "SCHEDULED"] } },
        data: { status: "PAUSED" },
      });
      await this.audit(database, rule.programId, actorUserId, "loyalty.rule.paused", reason, {
        ruleId,
      });
      return this.requireRule(database, ruleId);
    });
  }

  private data(input: LoyaltyRewardRuleDraftInput) {
    if (
      !/^[A-Z0-9_-]{2,100}$/.test(input.code.trim().toUpperCase()) ||
      !Number.isSafeInteger(input.priority) ||
      input.priority < 0 ||
      input.priority > 10_000
    )
      throw new ConflictException("Loyalty reward rule inputs are invalid");
    if (!this.isRecord(input.conditions) || !this.isRecord(input.formula))
      throw new ConflictException("Rule conditions and formula must be objects");
    if (
      (input.validFrom !== null &&
        input.validFrom !== undefined &&
        Number.isNaN(input.validFrom.getTime())) ||
      (input.validUntil !== null &&
        input.validUntil !== undefined &&
        Number.isNaN(input.validUntil.getTime())) ||
      (input.validFrom !== null &&
        input.validFrom !== undefined &&
        input.validUntil !== null &&
        input.validUntil !== undefined &&
        input.validUntil <= input.validFrom)
    )
      throw new ConflictException("Rule version validity window is invalid");
    const maximumPoints =
      input.maximumPoints === null || input.maximumPoints === undefined
        ? null
        : this.points(input.maximumPoints, "maximumPoints");
    return {
      code: input.code.trim().toUpperCase(),
      priority: input.priority,
      stackable: input.stackable,
      version: {
        conditions: input.conditions as Prisma.InputJsonValue,
        formula: input.formula as Prisma.InputJsonValue,
        maximumPoints,
        validFrom: input.validFrom ?? null,
        validUntil: input.validUntil ?? null,
        status: "DRAFT" as const,
      },
    };
  }

  private points(value: string, label: string) {
    if (!/^[0-9]+$/.test(value))
      throw new ConflictException(`${label} must be a whole-number string`);
    return BigInt(value);
  }
  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
  private async requireProgram(database: Pick<PrismaService, "loyaltyProgram">, programId: string) {
    const program = await database.loyaltyProgram.findUnique({ where: { id: programId } });
    if (program === null) throw new NotFoundException("Loyalty program not found");
    return program;
  }
  private async requireRule(database: Pick<PrismaService, "loyaltyRewardRule">, ruleId: string) {
    const rule = await database.loyaltyRewardRule.findUnique({ where: { id: ruleId } });
    if (rule === null) throw new NotFoundException("Loyalty reward rule not found");
    return rule;
  }
  private async requireVersion(
    database: Pick<PrismaService, "loyaltyRewardRuleVersion">,
    versionId: string,
  ) {
    const version = await database.loyaltyRewardRuleVersion.findUnique({
      where: { id: versionId },
      include: { rule: true },
    });
    if (version === null) throw new NotFoundException("Loyalty reward rule version not found");
    return version;
  }
  private async transition(
    versionId: string,
    from: "DRAFT" | "REVIEW",
    to: "REVIEW" | "SCHEDULED",
    actorUserId: string,
    reason: string,
    action: string,
    data: Record<string, string> = {},
  ) {
    return this.prisma.$transaction(async (database) => {
      const current = await this.requireVersion(database, versionId);
      const changed = await database.loyaltyRewardRuleVersion.updateMany({
        where: { id: versionId, status: from },
        data: { status: to, ...data },
      });
      if (changed.count !== 1)
        throw new ConflictException("Rule version changed or is not ready for this transition");
      await database.loyaltyRewardRule.update({
        where: { id: current.ruleId },
        data: { status: to },
      });
      await this.audit(
        database,
        current.rule.programId,
        actorUserId,
        `loyalty.rule.${action}`,
        reason,
        { ruleId: current.ruleId, versionId },
      );
      return this.requireVersion(database, versionId);
    });
  }
  private audit(
    database: Pick<PrismaService, "loyaltyAudit" | "accessAudit">,
    programId: string,
    actorUserId: string,
    action: string,
    reason: string,
    details: Record<string, string>,
  ) {
    return Promise.all([
      database.loyaltyAudit.create({
        data: { action, actorUserId, details: details, programId, reason },
      }),
      database.accessAudit.create({
        data: {
          action,
          actorUserId,
          details: details,
          reason,
          targetId: programId,
          targetType: "loyalty_reward_rule",
        },
      }),
    ]);
  }
}
