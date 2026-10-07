import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function shareFixture() {
  const holder = {
    id: "holder",
    shareId: "share",
    acceptedAt: null as Date | null,
    member: { termsVersionAccepted: "v1", termsAcceptedAt: new Date(0) as Date | null },
    share: {
      id: "share",
      tontineId: "tontine",
      status: "PENDING_ACCEPTANCE",
      tontine: { status: "DRAFT", termsVersion: "v1" },
    },
  };
  const controls = { pending: 0, conflicts: 0, attempts: 0, holderClaim: 1, shareClaim: 1 };
  const calls = { holderWrites: 0, shareWrites: 0, audits: 0 };
  const database = {
    tontineParticipationShareHolder: {
      findFirst: () => Promise.resolve(structuredClone(holder)),
      updateMany: () => {
        calls.holderWrites += 1;
        if (controls.holderClaim === 1) holder.acceptedAt = new Date();
        return Promise.resolve({ count: controls.holderClaim });
      },
      count: () => Promise.resolve(controls.pending),
    },
    tontineParticipationShare: {
      updateMany: () => {
        calls.shareWrites += 1;
        if (controls.shareClaim === 1) holder.share.status = "ACTIVE";
        return Promise.resolve({ count: controls.shareClaim });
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
    $transaction: (
      callback: (client: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      controls.attempts += 1;
      if (controls.conflicts > 0) {
        controls.conflicts -= 1;
        return Promise.reject(Object.assign(new Error("Concurrent acceptance"), { code: "P2034" }));
      }
      return callback(database);
    },
  };
  return {
    service: new TontineService(prisma as never, {} as never, {} as never),
    holder,
    controls,
    calls,
  };
}

void test("retrying an accepted share preserves consent and produces no duplicate audit", async () => {
  const { service, holder, calls } = shareFixture();
  const first = await service.acceptParticipationShare("member", "tnt_ref", "tns_ref");
  const acceptedAt = holder.acceptedAt;
  const second = await service.acceptParticipationShare("member", "tnt_ref", "tns_ref");
  assert.deepEqual(first, second);
  assert.equal(holder.acceptedAt, acceptedAt);
  assert.deepEqual(calls, { holderWrites: 1, shareWrites: 1, audits: 1 });
});

void test("a part stays pending until all co-holders have consented", async () => {
  const { service, controls, calls } = shareFixture();
  controls.pending = 1;
  const result = await service.acceptParticipationShare("member", "tnt_ref", "tns_ref");
  assert.equal(result.status, "PENDING_ACCEPTANCE");
  assert.equal(calls.shareWrites, 0);
  await service.acceptParticipationShare("member", "tnt_ref", "tns_ref");
  assert.equal(calls.holderWrites, 1);
  assert.equal(calls.audits, 1);
});

void test("obsolete terms or missing membership consent cannot accept a part", async () => {
  for (const change of [{ termsVersionAccepted: "v0" }, { termsAcceptedAt: null }]) {
    const { service, holder, calls } = shareFixture();
    Object.assign(holder.member, change);
    await assert.rejects(
      service.acceptParticipationShare("member", "tnt_ref", "tns_ref"),
      /Current tontine terms/,
    );
    assert.equal(calls.holderWrites, 0);
  }
});

void test("new share consent cannot be written after group activation or cancellation", async () => {
  for (const status of ["ACTIVE", "PAUSED", "SUSPENDED_RISK", "CANCELLED"]) {
    const { service, holder, calls } = shareFixture();
    holder.share.tontine.status = status;
    await assert.rejects(
      service.acceptParticipationShare("member", "tnt_ref", "tns_ref"),
      /frozen after activation/,
    );
    assert.equal(calls.holderWrites, 0);
  }
});

void test("serialization conflicts are retried without duplicating consent", async () => {
  const { service, controls, calls } = shareFixture();
  controls.conflicts = 2;
  const result = await service.acceptParticipationShare("member", "tnt_ref", "tns_ref");
  assert.equal(result.status, "ACTIVE");
  assert.equal(controls.attempts, 3);
  assert.equal(calls.holderWrites, 1);
  assert.equal(calls.audits, 1);
});

void test("persistent serialization conflicts stop after three attempts", async () => {
  const { service, controls, calls } = shareFixture();
  controls.conflicts = 10;
  await assert.rejects(
    service.acceptParticipationShare("member", "tnt_ref", "tns_ref"),
    /Concurrent acceptance/,
  );
  assert.equal(controls.attempts, 3);
  assert.equal(calls.holderWrites, 0);
});

function membershipFixture() {
  const member = {
    id: "member",
    status: "PENDING_KYC",
    termsVersionAccepted: "v1",
    termsAcceptedAt: new Date(0) as Date | null,
    kycLevelSnapshot: null,
    updatedAt: new Date(0),
    tontine: {
      id: "tontine",
      publicReference: "tnt_ref",
      status: "DRAFT",
      termsVersion: "v1",
      countryCode: "ML",
      environment: "SANDBOX",
    },
  };
  const profile = {
    status: "APPROVED",
    countryCode: "ML",
    level: "STANDARD",
    expiresAt: null as Date | null,
  };
  const calls = { writes: 0, audits: 0, notifications: 0 };
  const controls = { claimCount: 1 };
  const database = {
    tontineMember: {
      findFirst: () => Promise.resolve(structuredClone(member)),
      updateMany: (input: { data: Record<string, unknown> }) => {
        calls.writes += 1;
        if (controls.claimCount === 1) Object.assign(member, input.data);
        return Promise.resolve({ count: controls.claimCount });
      },
      findUniqueOrThrow: () =>
        Promise.resolve({
          status: member.status,
          kycLevelSnapshot: member.kycLevelSnapshot,
          updatedAt: member.updatedAt,
        }),
    },
    kycProfile: { findUnique: () => Promise.resolve(profile) },
    tontineAudit: {
      create: () => {
        calls.audits += 1;
        return Promise.resolve({});
      },
    },
  };
  const service = new TontineService(
    {
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    {
      createWithClient: () => {
        calls.notifications += 1;
        return Promise.resolve({});
      },
    } as never,
    {} as never,
  );
  return { service, member, profile, calls, controls };
}

void test("lost share consent or activation claims do not produce an audit", async () => {
  for (const target of ["holderClaim", "shareClaim"] as const) {
    const { service, controls, calls } = shareFixture();
    controls[target] = 0;
    await assert.rejects(
      service.acceptParticipationShare("member", "tnt_ref", "tns_ref"),
      /already/,
    );
    assert.equal(calls.audits, 0);
  }
});

void test("lost membership claims produce neither audit nor notification", async () => {
  const state = membershipFixture();
  state.controls.claimCount = 0;
  await assert.rejects(state.service.refreshMembershipKyc("member", "tnt_ref"), /already claimed/);
  assert.equal(state.calls.audits, 0);
  assert.equal(state.calls.notifications, 0);
  state.member.status = "PENDING_ACCEPTANCE";
  state.member.termsAcceptedAt = null;
  await assert.rejects(
    state.service.acceptMembershipTerms("member", "tnt_ref", "v1"),
    /changed before/,
  );
  assert.equal(state.calls.audits, 0);
});

void test("a KYC eligible pending membership activates once and a retry has no side effects", async () => {
  const { service, calls } = membershipFixture();
  const first = await service.refreshMembershipKyc("member", "tnt_ref");
  const second = await service.refreshMembershipKyc("member", "tnt_ref");
  assert.deepEqual(first, second);
  assert.equal(first.status, "ACTIVE");
  assert.deepEqual(calls, { writes: 1, audits: 1, notifications: 1 });
});

void test("removed, suspended or approval-pending memberships cannot self-reactivate through KYC", async () => {
  for (const status of [
    "REMOVED",
    "SUSPENDED",
    "REJECTED",
    "INVITED",
    "PENDING_APPROVAL",
    "REPLACED",
  ]) {
    const { service, member, calls } = membershipFixture();
    member.status = status;
    await assert.rejects(service.refreshMembershipKyc("member", "tnt_ref"), /current state/);
    assert.equal(calls.writes, 0);
    assert.equal(calls.notifications, 0);
  }
});

void test("stale terms, expired KYC and foreign country prevent membership activation", async () => {
  for (const mutate of [
    (state: ReturnType<typeof membershipFixture>) => {
      state.member.termsVersionAccepted = "v0";
    },
    (state: ReturnType<typeof membershipFixture>) => {
      state.profile.expiresAt = new Date(0);
    },
    (state: ReturnType<typeof membershipFixture>) => {
      state.profile.countryCode = "FR";
    },
  ]) {
    const state = membershipFixture();
    mutate(state);
    await assert.rejects(state.service.refreshMembershipKyc("member", "tnt_ref"));
    assert.equal(state.calls.writes, 0);
  }
});

void test("new membership after start must use the replacement workflow", async () => {
  const { service, member, calls } = membershipFixture();
  member.tontine.status = "ACTIVE";
  await assert.rejects(service.refreshMembershipKyc("member", "tnt_ref"), /replacement workflow/);
  assert.equal(calls.writes, 0);
});

void test("replaying terms acceptance preserves its original timestamp and active status", async () => {
  const { service, member, calls } = membershipFixture();
  member.status = "ACTIVE";
  const original = member.termsAcceptedAt;
  const result = await service.acceptMembershipTerms("member", "tnt_ref", "v1");
  assert.deepEqual(result.termsAcceptedAt, original);
  assert.equal(result.status, "ACTIVE");
  assert.equal(calls.writes, 0);
});

void test("new terms acceptance is audited once and repeated consent does not rewrite its timestamp", async () => {
  const { service, member, calls } = membershipFixture();
  member.status = "PENDING_ACCEPTANCE";
  member.termsAcceptedAt = null;
  const first = await service.acceptMembershipTerms("member", "tnt_ref", "v1");
  const second = await service.acceptMembershipTerms("member", "tnt_ref", "v1");
  assert.deepEqual(first, second);
  assert.equal(calls.writes, 1);
  assert.equal(calls.audits, 1);
});
