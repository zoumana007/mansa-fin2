import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../database/prisma.service.js";

export interface CampaignDraftInput {
  code: string;
  name: string;
  maximumPoints: string;
  validFrom?: Date | null;
  validUntil?: Date | null;
}

@Injectable()
export class LoyaltyCampaignGovernanceService {
  constructor(private readonly prisma: PrismaService) {}
  list(programId: string) {
    return this.prisma.loyaltyCampaign.findMany({
      where: { programId },
      include: { budget: true },
      orderBy: { updatedAt: "desc" },
    });
  }
  async createDraft(
    programId: string,
    input: CampaignDraftInput,
    actorUserId: string,
    reason: string,
  ) {
    const data = this.data(input);
    return this.prisma.$transaction(async (database) => {
      await this.program(database, programId);
      const campaign = await database.loyaltyCampaign.create({
        data: {
          code: data.code,
          createdByUserId: actorUserId,
          name: data.name,
          programId,
          validFrom: data.validFrom,
          validUntil: data.validUntil,
        },
      });
      await database.loyaltyCampaignBudget.create({
        data: { campaignId: campaign.id, maximumPoints: data.maximumPoints },
      });
      await this.audit(
        database,
        programId,
        actorUserId,
        "loyalty.campaign.draft.created",
        reason,
        campaign.id,
      );
      return campaign;
    });
  }
  async review(campaignId: string, actorUserId: string, reason: string) {
    const current = await this.campaign(this.prisma, campaignId);
    if (current.createdByUserId === actorUserId)
      throw new ConflictException("Campaign maker cannot review it");
    return this.transition(campaignId, "DRAFT", "SCHEDULED", actorUserId, reason, {
      reviewedByUserId: actorUserId,
    });
  }
  async activate(campaignId: string, actorUserId: string, reason: string) {
    const current = await this.campaign(this.prisma, campaignId);
    if (current.createdByUserId === actorUserId)
      throw new ConflictException("Campaign maker cannot activate it");
    if (current.validFrom !== null && current.validFrom > new Date())
      throw new ConflictException("Campaign is not yet effective");
    const program = await this.program(this.prisma, current.programId);
    if (program.status !== "ACTIVE") throw new ConflictException("Campaign program is not active");
    return this.transition(campaignId, "SCHEDULED", "ACTIVE", actorUserId, reason);
  }
  async pause(campaignId: string, actorUserId: string, reason: string) {
    return this.prisma.$transaction(async (database) => {
      const current = await this.campaign(database, campaignId);
      if (current.status !== "ACTIVE" && current.status !== "SCHEDULED")
        throw new ConflictException("Only active or scheduled campaigns can be paused");
      await database.loyaltyCampaign.update({
        where: { id: campaignId },
        data: { status: "PAUSED" },
      });
      await this.audit(
        database,
        current.programId,
        actorUserId,
        "loyalty.campaign.paused",
        reason,
        campaignId,
      );
      return this.campaign(database, campaignId);
    });
  }
  private data(input: CampaignDraftInput) {
    if (
      !/^[A-Z0-9_-]{2,100}$/.test(input.code.trim().toUpperCase()) ||
      input.name.trim().length === 0 ||
      input.name.trim().length > 160 ||
      !/^[0-9]+$/.test(input.maximumPoints) ||
      (input.validFrom !== null &&
        input.validFrom !== undefined &&
        input.validUntil !== null &&
        input.validUntil !== undefined &&
        input.validUntil <= input.validFrom)
    )
      throw new ConflictException("Campaign inputs are invalid");
    return {
      code: input.code.trim().toUpperCase(),
      maximumPoints: BigInt(input.maximumPoints),
      name: input.name.trim(),
      validFrom: input.validFrom ?? null,
      validUntil: input.validUntil ?? null,
    };
  }
  private async transition(
    id: string,
    from: "DRAFT" | "SCHEDULED",
    to: "SCHEDULED" | "ACTIVE",
    actor: string,
    reason: string,
    data: Record<string, string> = {},
  ) {
    return this.prisma.$transaction(async (database) => {
      const current = await this.campaign(database, id);
      const changed = await database.loyaltyCampaign.updateMany({
        where: { id, status: from },
        data: { status: to, ...data },
      });
      if (changed.count !== 1) throw new ConflictException("Campaign changed before transition");
      await this.audit(
        database,
        current.programId,
        actor,
        `loyalty.campaign.${to.toLowerCase()}`,
        reason,
        id,
      );
      return this.campaign(database, id);
    });
  }
  private async program(database: Pick<PrismaService, "loyaltyProgram">, id: string) {
    const item = await database.loyaltyProgram.findUnique({ where: { id } });
    if (item === null) throw new NotFoundException("Loyalty program not found");
    return item;
  }
  private async campaign(database: Pick<PrismaService, "loyaltyCampaign">, id: string) {
    const item = await database.loyaltyCampaign.findUnique({
      where: { id },
      include: { budget: true },
    });
    if (item === null) throw new NotFoundException("Loyalty campaign not found");
    return item;
  }
  private audit(
    database: Pick<PrismaService, "loyaltyAudit" | "accessAudit">,
    programId: string,
    actorUserId: string,
    action: string,
    reason: string,
    campaignId: string,
  ) {
    const details = { campaignId } as Prisma.InputJsonValue;
    return Promise.all([
      database.loyaltyAudit.create({ data: { action, actorUserId, details, programId, reason } }),
      database.accessAudit.create({
        data: {
          action,
          actorUserId,
          details,
          reason,
          targetId: campaignId,
          targetType: "loyalty_campaign",
        },
      }),
    ]);
  }
}
