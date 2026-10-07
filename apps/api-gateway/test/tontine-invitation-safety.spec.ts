import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function fixture() {
  const state = {
    groupStatus: "DRAFT",
    member: null as {
      id: string;
      status: string;
      termsAcceptedAt?: Date | null;
      joinedAt?: Date | null;
    } | null,
    invitation: null as { publicReference: string; status: string; expiresAt: Date } | null,
    recipient: "recipient",
    authorized: true,
    memberClaim: 1,
    invitationClaim: 1,
    acceptedAt: null as Date | null,
  };
  const calls = { members: 0, invitations: 0, notifications: 0, audits: 0 };
  const database = {
    tontine: {
      findFirst: () =>
        Promise.resolve(
          state.authorized
            ? {
                id: "group",
                status: state.groupStatus,
                publicReference: "tnt_ref",
                countryCode: "ML",
                environment: "SANDBOX",
              }
            : null,
        ),
    },
    user: { findFirst: () => Promise.resolve({ id: state.recipient }) },
    tontineMember: {
      findUnique: () => Promise.resolve(state.member),
      create: () => {
        calls.members += 1;
        state.member = { id: "member", status: "INVITED" };
        return Promise.resolve(state.member);
      },
      updateMany: (input: {
        where: {
          status: string;
          tontine?: { status: { in: string[] } };
          contributions?: { none: object };
          beneficiaryRounds?: { none: object };
          participationShareHoldings?: { none: object };
        };
        data: { status: string };
      }) => {
        if (input.where.status === "REMOVED") {
          assert.deepEqual(input.where.contributions, { none: {} });
          assert.deepEqual(input.where.beneficiaryRounds, { none: {} });
          assert.deepEqual(input.where.participationShareHoldings, { none: {} });
        }
        calls.members += 1;
        const count =
          state.member?.status === input.where.status &&
          (input.where.tontine === undefined ||
            input.where.tontine.status.in.includes(state.groupStatus))
            ? state.memberClaim
            : 0;
        if (count === 1 && state.member !== null) state.member.status = input.data.status;
        return Promise.resolve({ count });
      },
    },
    tontineInvitation: {
      findUnique: () => Promise.resolve(state.invitation),
      findFirst: () =>
        Promise.resolve({
          id: "invitation",
          tontineId: "group",
          status: state.acceptedAt === null ? "PENDING" : "ACCEPTED",
          acceptedAt: state.acceptedAt,
          expiresAt: new Date(Date.now() + 60_000),
        }),
      upsert: (input: { create: { publicReference: string; expiresAt: Date } }) => {
        calls.invitations += 1;
        state.invitation = {
          publicReference: input.create.publicReference,
          status: "PENDING",
          expiresAt: input.create.expiresAt,
        };
        return Promise.resolve(state.invitation);
      },
      updateMany: (input: { data: { acceptedAt: Date } }) => {
        if (state.invitationClaim === 1) state.acceptedAt = input.data.acceptedAt;
        return Promise.resolve({ count: state.invitationClaim });
      },
    },
    tontineAudit: {
      create: () => {
        calls.audits += 1;
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    tontineInvitation: database.tontineInvitation,
    $transaction: (
      callback: (client: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      return callback(database);
    },
  };
  const service = new TontineService(
    prisma as never,
    {
      createWithClient: () => {
        calls.notifications += 1;
        return Promise.resolve({});
      },
    } as never,
    {} as never,
  );
  const input = {
    recipientHandle: "@recipient",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  return { state, calls, service, input };
}

void test("a first invitation creates only an invited membership, notification and audit", async () => {
  const { service, calls, state, input } = fixture();
  const result = await service.invite("creator", "tnt_ref", input);
  assert.equal(result.status, "PENDING");
  assert.equal(state.member?.status, "INVITED");
  assert.deepEqual(calls, { members: 1, invitations: 1, notifications: 1, audits: 1 });
});

void test("repeated sends preserve the pending invitation and send no duplicate notification", async () => {
  const { service, calls, input } = fixture();
  const first = await service.invite("creator", "tnt_ref", input);
  const second = await service.invite("creator", "tnt_ref", input);
  assert.deepEqual(second, first);
  assert.deepEqual(calls, { members: 1, invitations: 1, notifications: 1, audits: 1 });
});

void test("an expired or revoked invitation-only membership can be invited again without erasing history", async () => {
  for (const status of ["EXPIRED", "REVOKED"]) {
    const { service, state, calls, input } = fixture();
    state.member = { id: "member", status: "REMOVED", termsAcceptedAt: null, joinedAt: null };
    state.invitation = { publicReference: "old_ref", status, expiresAt: new Date(0) };
    const result = await service.invite("creator", "tnt_ref", input);
    assert.notEqual(result.publicReference, "old_ref");
    assert.equal(state.member.status, "INVITED");
    assert.deepEqual(calls, { members: 1, invitations: 1, notifications: 1, audits: 1 });
  }
});

void test("a retired membership with consent or past participation cannot be reopened", async () => {
  for (const field of ["termsAcceptedAt", "joinedAt"] as const) {
    const { service, state, calls, input } = fixture();
    state.member = { id: "member", status: "REMOVED", termsAcceptedAt: null, joinedAt: null };
    state.member[field] = new Date(0);
    state.invitation = { publicReference: "old_ref", status: "EXPIRED", expiresAt: new Date(0) };
    await assert.rejects(service.invite("creator", "tnt_ref", input), /cannot be reset/);
    assert.equal(calls.members, 0);
  }
});

void test("a retired invitation-only membership cannot be reopened if the safety claim fails", async () => {
  const { service, state, calls, input } = fixture();
  state.member = { id: "member", status: "REMOVED", termsAcceptedAt: null, joinedAt: null };
  state.invitation = { publicReference: "old_ref", status: "EXPIRED", expiresAt: new Date(0) };
  state.memberClaim = 0;
  await assert.rejects(service.invite("creator", "tnt_ref", input), /cannot be reset/);
  assert.equal(state.member.status, "REMOVED");
  assert.equal(calls.invitations, 0);
  assert.equal(calls.notifications, 0);
  assert.equal(calls.audits, 0);
});

void test("invitations cannot overwrite existing membership states", async () => {
  for (const status of [
    "ACTIVE",
    "SUSPENDED",
    "REMOVED",
    "REPLACED",
    "PENDING_KYC",
    "PENDING_ACCEPTANCE",
    "PENDING_APPROVAL",
    "REJECTED",
    "EXIT_REQUESTED",
    "COMPLETED",
  ]) {
    const { service, state, calls, input } = fixture();
    state.member = { id: "member", status };
    await assert.rejects(service.invite("creator", "tnt_ref", input), /cannot be reset/);
    assert.equal(state.member.status, status);
    assert.deepEqual(calls, { members: 0, invitations: 0, notifications: 0, audits: 0 });
  }
});

void test("new invitations cannot bypass the replacement workflow after activation", async () => {
  for (const status of [
    "ACTIVE",
    "PAUSED",
    "SUSPENDED_RISK",
    "CANCELLED",
    "COMPLETED",
    "ARCHIVED",
  ]) {
    const { service, state, calls, input } = fixture();
    state.groupStatus = status;
    await assert.rejects(service.invite("creator", "tnt_ref", input), /replacement workflow/);
    assert.equal(calls.members, 0);
  }
});

void test("invalid dates, expired dates, self-invitations and unauthorized creators write nothing", async () => {
  for (const kind of ["invalid", "past", "self", "unauthorized"]) {
    const { service, state, calls, input } = fixture();
    if (kind === "invalid") input.expiresAt = "invalid";
    if (kind === "past") input.expiresAt = new Date(0).toISOString();
    if (kind === "self") state.recipient = "creator";
    if (kind === "unauthorized") state.authorized = false;
    await assert.rejects(service.invite("creator", "tnt_ref", input));
    assert.deepEqual(calls, { members: 0, invitations: 0, notifications: 0, audits: 0 });
  }
});

void test("accepting an invitation only changes an invited membership and records an audit", async () => {
  const { service, state, calls } = fixture();
  state.member = { id: "member", status: "INVITED" };
  const result = await service.acceptInvitation("recipient", "tni_ref");
  assert.equal(result.status, "ACCEPTED");
  assert.equal(state.member.status, "PENDING_KYC");
  assert.equal(calls.audits, 1);
  const replay = await service.acceptInvitation("recipient", "tni_ref");
  assert.deepEqual(replay, result);
  assert.equal(calls.audits, 1);
  assert.equal(calls.members, 1);
});

void test("invitation acceptance cannot demote a member or join an activated group", async () => {
  for (const kind of ["activeMember", "suspendedMember", "activeGroup", "lostClaim"]) {
    const { service, state, calls } = fixture();
    state.member = {
      id: "member",
      status:
        kind === "activeMember" ? "ACTIVE" : kind === "suspendedMember" ? "SUSPENDED" : "INVITED",
    };
    if (kind === "activeGroup") state.groupStatus = "ACTIVE";
    if (kind === "lostClaim") state.memberClaim = 0;
    await assert.rejects(service.acceptInvitation("recipient", "tni_ref"), /cannot be changed/);
    assert.equal(calls.audits, 0);
  }
});

void test("a lost invitation acceptance claim cannot change a member", async () => {
  const { service, state, calls } = fixture();
  state.invitationClaim = 0;
  state.member = { id: "member", status: "INVITED" };
  await assert.rejects(service.acceptInvitation("recipient", "tni_ref"), /no longer pending/);
  assert.equal(calls.members, 0);
  assert.equal(calls.audits, 0);
});
