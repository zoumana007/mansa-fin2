import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";

interface PointEntry {
  amount: bigint;
  createdAt: Date;
  expiresAt: Date | null;
  id: string;
  status: "PENDING" | "POSTED" | "REVERSED" | "BLOCKED";
  type: string;
}

/**
 * Reduces the immutable loyalty journal. This deliberately does not use wallet
 * balances or Ledger accounts: a point is not money until an explicit,
 * funded conversion is introduced by a later bounded domain workflow.
 */
export function summarizePointEntries(entries: PointEntry[], now = new Date()) {
  const posted = entries.filter(
    (entry) => entry.status === "POSTED" && (entry.expiresAt === null || entry.expiresAt > now),
  );
  const pending = entries.filter((entry) => entry.status === "PENDING");
  const balance = posted.reduce((total, entry) => total + entry.amount, 0n);
  const pendingBalance = pending.reduce((total, entry) => total + entry.amount, 0n);
  const expiringCredits = posted.filter(
    (entry): entry is PointEntry & { expiresAt: Date } =>
      entry.amount > 0n && entry.expiresAt !== null,
  );
  const nextExpiration =
    expiringCredits.sort((left, right) => left.expiresAt.getTime() - right.expiresAt.getTime())[0]
      ?.expiresAt ?? null;

  return {
    balance: balance.toString(),
    pendingBalance: pendingBalance.toString(),
    nextExpiration,
  };
}

@Injectable()
export class LoyaltyService {
  constructor(private readonly prisma: PrismaService) {}

  async getMine(userId: string) {
    const memberships = await this.prisma.loyaltyMembership.findMany({
      where: { userId, status: { in: ["ACTIVE", "PAUSED"] } },
      orderBy: { enrolledAt: "desc" },
      select: {
        id: true,
        status: true,
        enrolledAt: true,
        consentedAt: true,
        program: {
          select: { code: true, name: true, status: true, termsVersion: true, type: true },
        },
        pointEntries: {
          orderBy: { createdAt: "desc" },
          select: {
            amount: true,
            createdAt: true,
            expiresAt: true,
            id: true,
            status: true,
            type: true,
          },
        },
      },
    });

    return {
      memberships: memberships.map((membership) => {
        const summary = summarizePointEntries(membership.pointEntries);
        return {
          enrolledAt: membership.enrolledAt,
          id: membership.id,
          consentedAt: membership.consentedAt,
          program: membership.program,
          points: summary,
          status: membership.status,
          history: membership.pointEntries.map((entry) => ({
            amount: entry.amount.toString(),
            createdAt: entry.createdAt,
            expiresAt: entry.expiresAt,
            id: entry.id,
            status: entry.status,
            type: entry.type,
          })),
        };
      }),
    };
  }

  async getAvailablePrograms(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });
    if (user?.countryCode === null || user?.countryCode === undefined) return { programs: [] };
    const now = new Date();
    const programs = await this.prisma.loyaltyProgram.findMany({
      where: {
        countryCode: user.countryCode,
        status: "ACTIVE",
        AND: [
          { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
          { OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
        ],
      },
      orderBy: { name: "asc" },
      select: {
        code: true,
        countryCode: true,
        id: true,
        name: true,
        requiresConsent: true,
        termsVersion: true,
        type: true,
        memberships: { where: { userId }, select: { id: true, status: true } },
      },
    });
    return {
      programs: programs.map(({ memberships, ...program }) => ({
        ...program,
        membership: memberships[0] ?? null,
      })),
    };
  }

  async joinProgram(userId: string, programId: string, consented: boolean) {
    const now = new Date();
    return this.prisma.$transaction(async (database) => {
      const user = await database.user.findUnique({
        where: { id: userId },
        select: { countryCode: true },
      });
      if (user?.countryCode === null || user?.countryCode === undefined)
        throw new ConflictException("A verified country is required for loyalty enrollment");
      const program = await database.loyaltyProgram.findFirst({
        where: {
          id: programId,
          countryCode: user.countryCode,
          status: "ACTIVE",
          AND: [
            { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
            { OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
          ],
        },
      });
      if (program === null) throw new NotFoundException("Active loyalty program not found");
      if (program.requiresConsent && !consented)
        throw new ConflictException("Program consent is required before enrollment");
      const membership = await database.loyaltyMembership.upsert({
        where: { programId_userId: { programId, userId } },
        create: { programId, userId, source: "SELF_SERVICE", consentedAt: consented ? now : null },
        update: {
          status: "ACTIVE",
          endedAt: null,
          ...(consented ? { consentedAt: now } : {}),
        },
      });
      await this.audit(database, programId, membership.id, userId, "loyalty.membership.joined", {
        consented,
        termsVersion: program.termsVersion,
      });
      return membership;
    });
  }

  async leaveProgram(userId: string, programId: string) {
    return this.prisma.$transaction(async (database) => {
      const membership = await database.loyaltyMembership.findFirst({
        where: { programId, userId, status: { in: ["ACTIVE", "PAUSED"] } },
      });
      if (membership === null) throw new NotFoundException("Active loyalty membership not found");
      const endedAt = new Date();
      const updated = await database.loyaltyMembership.update({
        where: { id: membership.id },
        data: { status: "LEFT", endedAt },
      });
      await this.audit(database, programId, membership.id, userId, "loyalty.membership.left");
      return updated;
    });
  }

  private audit(
    database: Pick<PrismaService, "loyaltyAudit" | "accessAudit">,
    programId: string,
    membershipId: string,
    actorUserId: string,
    action: string,
    details?: Record<string, boolean | string>,
  ) {
    return Promise.all([
      database.loyaltyAudit.create({
        data: {
          action,
          actorUserId,
          ...(details === undefined ? {} : { details }),
          membershipId,
          programId,
        },
      }),
      database.accessAudit.create({
        data: {
          action,
          actorUserId,
          ...(details === undefined ? {} : { details }),
          targetId: membershipId,
          targetType: "loyalty_membership",
        },
      }),
    ]);
  }
}
