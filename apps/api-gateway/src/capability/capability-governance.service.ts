import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class CapabilityGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  async submit(ruleId: string, actorUserId: string, reason: string) {
    return this.transition(ruleId, "DRAFT", "REVIEW", actorUserId, reason, { createdByUserId: actorUserId });
  }

  async approve(ruleId: string, actorUserId: string, reason: string) {
    const rule = await this.requireRule(ruleId);
    if (rule.createdByUserId === actorUserId) throw new ConflictException("Rule maker cannot approve it");
    return this.transition(ruleId, "REVIEW", "APPROVED", actorUserId, reason, { approvedByUserId: actorUserId });
  }

  async publish(ruleId: string, actorUserId: string, reason: string) {
    const rule = await this.requireRule(ruleId);
    if (rule.approvedByUserId === actorUserId || rule.createdByUserId === actorUserId)
      throw new ConflictException("Rule maker or approver cannot publish it");
    return this.transition(ruleId, "APPROVED", "PUBLISHED", actorUserId, reason, { publishedAt: new Date() });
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
      if (updated.count !== 1) throw new ConflictException("Capability rule changed or is not ready");
      await database.accessAudit.create({
        data: { actorUserId, action: `capability.rule.${to.toLowerCase()}`, targetType: "capability_rule", targetId: ruleId, reason },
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
