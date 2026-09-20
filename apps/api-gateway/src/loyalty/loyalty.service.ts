import { Injectable } from "@nestjs/common";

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
  const nextExpiration = expiringCredits.sort(
    (left, right) => left.expiresAt.getTime() - right.expiresAt.getTime(),
  )[0]?.expiresAt ?? null;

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
          select: { amount: true, createdAt: true, expiresAt: true, id: true, status: true, type: true },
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
}
