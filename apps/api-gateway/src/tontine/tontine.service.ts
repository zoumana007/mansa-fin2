import { BadRequestException, Injectable } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";

const types = new Set(["ROTATING_STANDARD", "ROTATING_FLEXIBLE", "SAVINGS_POOL", "GOAL_BASED_GROUP", "ORGANIZATION_TONTINE", "FAMILY_TONTINE", "COMMUNITY_TONTINE", "OTHER_ALLOWED"]);
const frequencies = new Set(["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM_SCHEDULE"]);
const rotations = new Set(["FIXED_ORDER", "RANDOMIZED_BEFORE_START", "MEMBER_VOTE_BEFORE_START", "ADMIN_PROPOSED_MEMBER_APPROVED", "CUSTOM_ALLOWED_POLICY"]);

export interface CreateTontineDraftInput {
  name: string; description?: string; type: string; countryCode: string; currencyCode: string;
  contributionAmount: string; frequency: string; memberTargetCount: number; minMemberCount: number;
  maxMemberCount: number; rotationMethod: string; termsVersion: string; environment: string;
}

@Injectable()
export class TontineService {
  constructor(private readonly prisma: PrismaService) {}
  async createDraft(input: CreateTontineDraftInput, userId: string) {
    if (!types.has(input.type) || !frequencies.has(input.frequency) || !rotations.has(input.rotationMethod)) throw new BadRequestException("Tontine rules are invalid");
    const { minMemberCount: min, memberTargetCount: target, maxMemberCount: max } = input;
    if (!Number.isInteger(min) || min > target || target > max) throw new BadRequestException("Member counts are inconsistent");
    const { termsVersion } = input;
    return this.prisma.$transaction((database) => database.tontine.create({
      data: { publicReference: `tnt_${randomUUID().replaceAll("-", "")}`, name: input.name.trim(), ...(input.description === undefined ? {} : { description: input.description.trim() }), type: input.type as never, creatorUserId: userId, countryCode: input.countryCode, currencyCode: input.currencyCode, contributionAmount: BigInt(input.contributionAmount), frequency: input.frequency as never, memberTargetCount: target, minMemberCount: min, maxMemberCount: max, rotationMethod: input.rotationMethod as never, termsVersion, environment: input.environment, members: { create: { userId, role: "CREATOR", status: "PENDING_ACCEPTANCE" } }, ruleVersions: { create: { version: 1, effectiveAt: new Date(), contributionAmount: BigInt(input.contributionAmount), frequencyRule: { frequency: input.frequency }, termsHash: createHash("sha256").update(termsVersion).digest("hex"), createdByUserId: userId } } },
      select: { publicReference: true, status: true, createdAt: true },
    }));
  }
  listMine(userId: string) {
    return this.prisma.tontine.findMany({ where: { members: { some: { userId } } }, orderBy: { updatedAt: "desc" }, select: { publicReference: true, name: true, status: true, currencyCode: true, contributionAmount: true, frequency: true, members: { where: { userId }, select: { role: true, status: true } } } });
  }
}
