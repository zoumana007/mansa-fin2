import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";
import type { TontineInvitationProcessor } from "../../src/tontine/tontine-invitation.processor.js";
import type { TontineDecisionProcessor } from "../../src/tontine/tontine-decision.processor.js";

/** Expiration-only fixtures: no membership acceptance, vote or financial settlement is simulated. */
export async function exerciseExpiryLifecycle(
  f: Fixture,
  invitations: TontineInvitationProcessor,
  decisions: TontineDecisionProcessor,
) {
  const group = await f.prisma.tontine.findUniqueOrThrow({
    where: { publicReference: "tnt_scheduler_active" },
  });
  const past = new Date(Date.now() - 60_000),
    future = new Date(Date.now() + 86_400_000);
  const records: { id: string; memberId: string; target: string; memberStatus: string }[] = [];
  for (const [label, status, memberStatus, expiresAt] of [
    ["expired", "PENDING", "INVITED", past],
    ["valid", "PENDING", "INVITED", future],
    ["accepted", "ACCEPTED", "ACTIVE", past],
    ["protected", "PENDING", "ACTIVE", past],
  ] as const) {
    const recipient = await f.actor(`expiry_${label}`);
    const member = await f.prisma.tontineMember.create({
      data: { tontineId: group.id, userId: recipient.user.id, status: memberStatus },
    });
    const invitation = await f.prisma.tontineInvitation.create({
      data: {
        publicReference: `tni_expiry_${label}`,
        tontineId: group.id,
        invitedByUserId: f.creator.user.id,
        recipientUserId: recipient.user.id,
        status,
        expiresAt,
        ...(status === "ACCEPTED" ? { acceptedAt: past } : {}),
      },
    });
    records.push({
      id: invitation.id,
      memberId: member.id,
      target: status === "PENDING" && expiresAt === past ? "EXPIRED" : status,
      memberStatus: label === "expired" ? "REMOVED" : memberStatus,
    });
  }
  const plans: { id: string; target: string; reference: string }[] = [];
  for (const [label, status, expiresAt] of [
    ["expired", "VOTING", past],
    ["valid", "VOTING", future],
    ["closed", "REJECTED", past],
  ] as const) {
    const decision = await f.prisma.tontineDecision.create({
      data: {
        publicReference: `tnd_expiry_${label}`,
        tontineId: group.id,
        proposedByUserId: f.creator.user.id,
        type: "LIFECYCLE_PAUSE",
        status,
        expiresAt,
        payload: { fixture: randomUUID() },
        quorumRule: {},
      },
    });
    plans.push({
      id: decision.id,
      reference: decision.publicReference,
      target: status === "VOTING" && expiresAt === past ? "EXPIRED" : status,
    });
  }
  const money = await f.prisma.ledgerTransaction.findMany({
    orderBy: { id: "asc" },
    include: { entries: { orderBy: { id: "asc" } } },
  });
  const rounds = await f.prisma.tontineRound.findMany({
    where: { tontineId: group.id },
    orderBy: { id: "asc" },
  });
  const votes = await f.prisma.tontineDecisionVote.findMany({
    where: { decisionId: { in: plans.map((row) => row.id) } },
  });
  await Promise.all([
    invitations.expirePendingInvitations(),
    invitations.expirePendingInvitations(),
    decisions.expireOpenDecisions(),
    decisions.expireOpenDecisions(),
  ]);
  await invitations.expirePendingInvitations();
  await decisions.expireOpenDecisions();
  for (const row of records) {
    const invitation = await f.prisma.tontineInvitation.findUniqueOrThrow({
      where: { id: row.id },
    });
    assert.equal(invitation.status, row.target);
    assert.equal(
      (await f.prisma.tontineMember.findUniqueOrThrow({ where: { id: row.memberId } })).status,
      row.memberStatus,
    );
    assert.equal(
      await f.prisma.tontineAudit.count({
        where: {
          tontineId: group.id,
          action: "tontine.invitation.expired",
          details: { path: ["invitationReference"], equals: invitation.publicReference },
        },
      }),
      row.target === "EXPIRED" ? 1 : 0,
    );
  }
  for (const row of plans) {
    assert.equal(
      (await f.prisma.tontineDecision.findUniqueOrThrow({ where: { id: row.id } })).status,
      row.target,
    );
    assert.equal(
      await f.prisma.tontineAudit.count({
        where: {
          tontineId: group.id,
          action: "tontine.decision.expired",
          details: { path: ["decisionReference"], equals: row.reference },
        },
      }),
      row.target === "EXPIRED" ? 1 : 0,
    );
  }
  assert.equal(
    (await f.prisma.tontine.findUniqueOrThrow({ where: { id: group.id } })).status,
    "ACTIVE",
  );
  assert.deepEqual(
    await f.prisma.tontineRound.findMany({
      where: { tontineId: group.id },
      orderBy: { id: "asc" },
    }),
    rounds,
  );
  assert.deepEqual(
    await f.prisma.tontineDecisionVote.findMany({
      where: { decisionId: { in: plans.map((row) => row.id) } },
    }),
    votes,
  );
  assert.deepEqual(
    await f.prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    money,
  );
}
