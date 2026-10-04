import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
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
export interface InviteTontineMemberInput { recipientHandle: string; expiresAt: string }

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
  async detail(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({ where: { publicReference: tontineReference, members: { some: { userId } } }, select: { publicReference: true, name: true, description: true, type: true, status: true, countryCode: true, currencyCode: true, contributionAmount: true, frequency: true, memberTargetCount: true, minMemberCount: true, startDate: true, visibility: true, rotationMethod: true, members: { orderBy: { createdAt: "asc" }, select: { status: true, role: true, rotationPosition: true, user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } } } } } });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    return tontine;
  }
  async rounds(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({ where: { publicReference: tontineReference, members: { some: { userId } } }, select: { id: true } });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    return this.prisma.tontineRound.findMany({ where: { tontineId: tontine.id }, orderBy: { roundNumber: "asc" }, select: { roundNumber: true, opensAt: true, dueAt: true, graceEndsAt: true, expectedGrossAmount: true, confirmedGrossAmount: true, payoutStatus: true, beneficiaryMember: { select: { user: { select: { profile: { select: { firstName: true, mansaIdentifier: true } } } } } } } });
  }
  async invite(userId: string, tontineReference: string, input: InviteTontineMemberInput) {
    const [tontine, recipient] = await Promise.all([
      this.prisma.tontine.findFirst({ where: { publicReference: tontineReference, creatorUserId: userId }, select: { id: true } }),
      this.prisma.user.findFirst({ where: { profile: { mansaIdentifier: input.recipientHandle } }, select: { id: true } }),
    ]);
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    if (recipient === null || recipient.id === userId) throw new BadRequestException("Recipient is invalid");
    const expiresAt = new Date(input.expiresAt);
    if (expiresAt <= new Date()) throw new BadRequestException("Invitation must expire in the future");
    return this.prisma.$transaction(async (database) => {
      const existing = await database.tontineInvitation.findUnique({ where: { tontineId_recipientUserId: { tontineId: tontine.id, recipientUserId: recipient.id } }, select: { status: true } });
      if (existing?.status === "ACCEPTED") throw new ConflictException("Member has already accepted this tontine");
      await database.tontineMember.upsert({ where: { tontineId_userId: { tontineId: tontine.id, userId: recipient.id } }, create: { tontineId: tontine.id, userId: recipient.id, status: "INVITED" }, update: { status: "INVITED" } });
      return database.tontineInvitation.upsert({ where: { tontineId_recipientUserId: { tontineId: tontine.id, recipientUserId: recipient.id } }, create: { publicReference: `tni_${randomUUID().replaceAll("-", "")}`, tontineId: tontine.id, invitedByUserId: userId, recipientUserId: recipient.id, expiresAt }, update: { status: "PENDING", expiresAt, revokedAt: null, acceptedAt: null, invitedByUserId: userId }, select: { publicReference: true, status: true, expiresAt: true } });
    });
  }
  async acceptInvitation(userId: string, invitationReference: string) {
    const invitation = await this.prisma.tontineInvitation.findFirst({ where: { publicReference: invitationReference, recipientUserId: userId }, select: { id: true, tontineId: true, status: true, expiresAt: true } });
    if (invitation === null) throw new UnauthorizedException("Invitation is unavailable");
    if (invitation.status !== "PENDING") throw new ConflictException("Invitation is no longer pending");
    if (invitation.expiresAt <= new Date()) { await this.prisma.tontineInvitation.update({ where: { id: invitation.id }, data: { status: "EXPIRED" } }); throw new ConflictException("Invitation has expired"); }
    return this.prisma.$transaction(async (database) => {
      await database.tontineMember.update({ where: { tontineId_userId: { tontineId: invitation.tontineId, userId } }, data: { status: "PENDING_KYC", joinedAt: new Date() } });
      return database.tontineInvitation.update({ where: { id: invitation.id }, data: { status: "ACCEPTED", acceptedAt: new Date() }, select: { publicReference: true, status: true, acceptedAt: true } });
    });
  }
  async refreshMembershipKyc(userId: string, tontineReference: string) {
    const [member, profile] = await Promise.all([
      this.prisma.tontineMember.findFirst({ where: { userId, tontine: { publicReference: tontineReference } }, select: { id: true, tontine: { select: { countryCode: true } } } }),
      this.prisma.kycProfile.findUnique({ where: { userId }, select: { countryCode: true, level: true, status: true, expiresAt: true } }),
    ]);
    if (member === null) throw new UnauthorizedException("Tontine membership is unavailable");
    if (profile?.countryCode !== member.tontine.countryCode || profile.status !== "APPROVED" || (profile.expiresAt !== null && profile.expiresAt <= new Date())) throw new ConflictException("KYC eligibility is not satisfied");
    return this.prisma.tontineMember.update({ where: { id: member.id }, data: { status: "ACTIVE", kycLevelSnapshot: profile.level }, select: { status: true, kycLevelSnapshot: true, updatedAt: true } });
  }
  async start(userId: string, tontineReference: string) {
    const tontine = await this.prisma.tontine.findFirst({ where: { publicReference: tontineReference, creatorUserId: userId }, include: { members: { where: { status: "ACTIVE" }, orderBy: { createdAt: "asc" } } } });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    if (tontine.status !== "DRAFT" && tontine.status !== "READY_TO_START") throw new ConflictException("Tontine cannot start from its current state");
    if (tontine.rotationMethod !== "FIXED_ORDER") throw new ConflictException("This rotation method requires its dedicated governance workflow");
    if (tontine.members.length < tontine.minMemberCount) throw new ConflictException("Minimum active members is not reached");
    const startAt = tontine.startDate ?? new Date();
    const next = (index: number) => {
      const date = new Date(startAt);
      if (tontine.frequency === "DAILY") date.setUTCDate(date.getUTCDate() + index);
      else if (tontine.frequency === "WEEKLY") date.setUTCDate(date.getUTCDate() + index * 7);
      else if (tontine.frequency === "BIWEEKLY") date.setUTCDate(date.getUTCDate() + index * 14);
      else if (tontine.frequency === "MONTHLY") date.setUTCMonth(date.getUTCMonth() + index);
      else throw new ConflictException("Custom schedule requires a dedicated calendar workflow");
      return date;
    };
    return this.prisma.$transaction(async (database) => {
      await database.tontineRound.createMany({ data: tontine.members.map((member, index) => { const opensAt = next(index); const dueAt = next(index + 1); return { tontineId: tontine.id, roundNumber: index + 1, beneficiaryMemberId: member.id, opensAt, dueAt, expectedGrossAmount: tontine.contributionAmount * BigInt(tontine.members.length) }; }) });
      return database.tontine.update({ where: { id: tontine.id }, data: { status: "ACTIVE", startDate: startAt }, select: { publicReference: true, status: true, startDate: true } });
    });
  }
  async transitionLifecycle(userId: string, tontineReference: string, target: "PAUSED" | "ACTIVE") {
    const tontine = await this.prisma.tontine.findFirst({ where: { publicReference: tontineReference, creatorUserId: userId }, select: { id: true, status: true } });
    if (tontine === null) throw new UnauthorizedException("Tontine is unavailable");
    const expected = target === "PAUSED" ? "ACTIVE" : "PAUSED";
    if (tontine.status !== expected) throw new ConflictException("Tontine lifecycle transition is not allowed");
    return this.prisma.tontine.update({ where: { id: tontine.id }, data: { status: target }, select: { publicReference: true, status: true, updatedAt: true } });
  }
}
