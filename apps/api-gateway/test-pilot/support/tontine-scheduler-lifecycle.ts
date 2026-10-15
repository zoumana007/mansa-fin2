import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";
import type { TontineContributionProcessor } from "../../src/tontine/tontine-contribution.processor.js";

/** Dated synthetic fixtures qualify the real worker, not product creation or a real cron deployment. */
export async function exerciseSchedulerLifecycle(
  f: Fixture,
  processor: TontineContributionProcessor,
) {
  const excluded = [
    "DRAFT",
    "PENDING_CONFIGURATION",
    "PENDING_VERIFICATION",
    "PENDING_MEMBERS",
    "READY_TO_START",
    "PAUSED",
    "SUSPENDED_RISK",
    "COMPLETING",
    "COMPLETED",
    "CANCEL_PENDING",
    "CANCELLED",
    "DISPUTED",
    "ARCHIVED",
  ] as const;
  const allGroups: string[] = [],
    protectedGroups: string[] = [];
  const now = Date.now();
  async function seed(
    label: string,
    status: (typeof excluded)[number] | "ACTIVE",
    inactiveMember = false,
  ) {
    const id = randomUUID();
    allGroups.push(id);
    if (status !== "ACTIVE" || inactiveMember) protectedGroups.push(id);
    await f.prisma.tontine.create({
      data: {
        id,
        publicReference: `tnt_scheduler_${label}`,
        name: "Scheduler lifecycle fixture",
        type: "ROTATING_STANDARD",
        status,
        creatorUserId: f.creator.user.id,
        countryCode: "ML",
        currencyCode: "XOF",
        environment: "SANDBOX",
        contributionAmount: 10000n,
        frequency: "MONTHLY",
        memberTargetCount: 2,
        minMemberCount: 2,
        maxMemberCount: 20,
        termsVersion: "scheduler_v1",
      },
    });
    const member = await f.prisma.tontineMember.create({
      data: {
        tontineId: id,
        userId: f.creator.user.id,
        role: "CREATOR",
        status: inactiveMember ? "SUSPENDED" : "ACTIVE",
        termsVersionAccepted: "scheduler_v1",
        termsAcceptedAt: new Date(now - 60_000),
      },
    });
    const cases = [
      { status: "EXPECTED" as const, due: -60_000, grace: 86_400_000 },
      { status: "EXPECTED" as const, due: -60_000, grace: null },
      { status: "GRACE_PERIOD" as const, due: -60_000, grace: -30_000 },
      { status: "EXPECTED" as const, due: 7_200_000, grace: null },
    ];
    for (const [index, item] of cases.entries()) {
      const dueAt = new Date(now + item.due);
      await f.prisma.tontineRound.create({
        data: {
          tontineId: id,
          roundNumber: index + 1,
          beneficiaryMemberId: member.id,
          opensAt: new Date(dueAt.getTime() - 60_000),
          dueAt,
          graceEndsAt: item.grace === null ? null : new Date(now + item.grace),
          expectedGrossAmount: 10000n,
          contributions: {
            create: {
              tontineId: id,
              memberId: member.id,
              publicReference: `tnc_sched_${label}_${String(index + 1)}`,
              amountBase: 10000n,
              amountDue: 10000n,
              status: item.status,
              dueAt,
            },
          },
        },
      });
    }
    return id;
  }
  for (const status of excluded) await seed(status, status);
  await seed("suspended_member", "ACTIVE", true);
  const active = await seed("active", "ACTIVE");
  const protectedBefore = await f.prisma.tontineContribution.findMany({
    where: { tontineId: { in: protectedGroups } },
    orderBy: { id: "asc" },
  });
  const ledgerBefore = await f.prisma.ledgerTransaction.findMany({
    orderBy: { id: "asc" },
    include: { entries: { orderBy: { id: "asc" } } },
  });
  const roundsBefore = await f.prisma.tontineRound.findMany({
    where: { tontineId: { in: allGroups } },
    orderBy: { id: "asc" },
  });
  await Promise.all([
    processor.refreshDueContributionStates(),
    processor.refreshDueContributionStates(),
  ]);
  await processor.refreshDueContributionStates();
  await Promise.all([
    processor.sendUpcomingContributionReminders(),
    processor.sendUpcomingContributionReminders(),
  ]);
  await processor.sendUpcomingContributionReminders();
  assert.deepEqual(
    await f.prisma.tontineContribution.findMany({
      where: { tontineId: { in: protectedGroups } },
      orderBy: { id: "asc" },
    }),
    protectedBefore,
  );
  assert.equal(
    await f.prisma.tontineAudit.count({ where: { tontineId: { in: protectedGroups } } }),
    0,
  );
  assert.equal(
    await f.prisma.notification.count({
      where: {
        businessReference: { startsWith: "tnc_sched_" },
        NOT: { businessReference: { startsWith: "tnc_sched_active_" } },
      },
    }),
    0,
  );
  const states = await f.prisma.tontineContribution.findMany({
    where: { tontineId: active },
    orderBy: { publicReference: "asc" },
  });
  assert.deepEqual(
    states.map((row) => row.status),
    ["GRACE_PERIOD", "LATE", "LATE", "EXPECTED"],
  );
  assert.equal(await f.prisma.tontineAudit.count({ where: { tontineId: active } }), 3);
  for (const [reference, type] of [
    ["tnc_sched_active_1", "tontine.contribution.grace_period"],
    ["tnc_sched_active_2", "tontine.contribution.late"],
    ["tnc_sched_active_3", "tontine.contribution.late"],
    ["tnc_sched_active_4", "tontine.contribution.upcoming"],
  ] as const) {
    assert.equal(
      await f.prisma.notification.count({
        where: {
          businessReference: reference,
          type,
          recipientUserId: f.creator.user.id,
          sensitivity: "PRIVATE",
        },
      }),
      1,
    );
  }
  assert.deepEqual(
    await f.prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    ledgerBefore,
  );
  assert.deepEqual(
    await f.prisma.tontineRound.findMany({
      where: { tontineId: { in: allGroups } },
      orderBy: { id: "asc" },
    }),
    roundsBefore,
  );
}
