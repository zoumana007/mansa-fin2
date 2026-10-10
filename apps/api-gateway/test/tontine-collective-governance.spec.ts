import assert from "node:assert/strict";
import { test } from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function fixture(type = "LIFECYCLE_PAUSE") {
  const state = {
    groupStatus: type === "LIFECYCLE_RESUME" ? "PAUSED" : "ACTIVE",
    decisionStatus: "VOTING",
    votes: [] as { voterUserId: string; choice: string }[],
    audits: [] as { action: string; details: unknown }[],
    notices: [] as { recipientUserId: string; idempotencyKey: string }[],
    creations: 0,
    dueAt: new Date("2099-02-10T00:00:00Z"),
    graceEndsAt: new Date("2099-02-12T00:00:00Z"),
    contributionDueAt: new Date("2099-02-10T00:00:00Z"),
  };
  const controls = {
    authorized: true,
    open: false,
    expiry: new Date("2100-01-01"),
    contributionStatus: "EXPECTED",
    payoutStatus: "NOT_READY",
    opensAt: new Date("2099-02-01"),
    claim: 1,
    conflicts: 0,
    attempts: 0,
    noticeFailure: false,
  };
  const members = [{ userId: "amina" }, { userId: "fatou" }];
  const payload: unknown =
    type === "ROUND_DUE_DATE_CHANGE"
      ? {
          roundNumber: 2,
          previousDueAt: "2099-02-10T00:00:00.000Z",
          newDueAt: "2099-02-15T00:00:00.000Z",
        }
      : {
          action: type.replace("LIFECYCLE_", ""),
          targetStatus:
            type === "LIFECYCLE_PAUSE"
              ? "PAUSED"
              : type === "LIFECYCLE_RESUME"
                ? "ACTIVE"
                : "CANCEL_PENDING",
        };
  const decision = {
    id: "decision",
    publicReference: "tnd_vote",
    type,
    payload,
    quorumRule: { eligibleVoterUserIds: ["amina", "fatou"] },
  };
  const group = () => ({
    id: "group",
    publicReference: "tnt_test",
    status: state.groupStatus,
    creatorUserId: "amina",
    countryCode: "ML",
    environment: "development",
    members,
  });
  const database = {
    tontine: {
      findFirst: (input: { where: { creatorUserId: string } }) =>
        Promise.resolve(
          controls.authorized && input.where.creatorUserId === "amina" ? group() : null,
        ),
      updateMany: (input: {
        where: { status: string | { in: string[] } };
        data: { status: string };
      }) => {
        const expected = input.where.status;
        const matches =
          typeof expected === "string"
            ? state.groupStatus === expected
            : expected.in.includes(state.groupStatus);
        if (!matches || controls.claim === 0) return Promise.resolve({ count: 0 });
        state.groupStatus = input.data.status;
        return Promise.resolve({ count: 1 });
      },
    },
    tontineDecision: {
      findFirst: (input: { where: { status?: string; expiresAt?: { gt: Date } } }) => {
        if (input.where.status !== undefined) {
          assert.ok(input.where.expiresAt?.gt instanceof Date);
          return Promise.resolve(controls.open ? { publicReference: "open" } : null);
        }
        return Promise.resolve({
          ...decision,
          status: state.decisionStatus,
          expiresAt: controls.expiry,
          tontine: group(),
        });
      },
      create: () => {
        state.creations += 1;
        return Promise.resolve({ ...decision, status: "VOTING", createdAt: new Date() });
      },
      updateMany: (input: { data: { status: string } }) => {
        if (controls.claim === 1) state.decisionStatus = input.data.status;
        return Promise.resolve({ count: controls.claim });
      },
    },
    tontineDecisionVote: {
      upsert: (input: { create: { voterUserId: string; choice: string } }) => {
        state.votes = [
          ...state.votes.filter((vote) => vote.voterUserId !== input.create.voterUserId),
          input.create,
        ];
        return Promise.resolve({});
      },
      findMany: () => Promise.resolve(state.votes),
    },
    tontineRound: {
      findFirst: () =>
        Promise.resolve({
          id: "round2",
          opensAt: controls.opensAt,
          dueAt: state.dueAt,
          graceEndsAt: state.graceEndsAt,
          payoutStatus: controls.payoutStatus,
          contributions: [{ status: controls.contributionStatus }],
        }),
      findMany: () =>
        Promise.resolve([
          { roundNumber: 1, dueAt: new Date("2099-01-10") },
          { roundNumber: 3, dueAt: new Date("2099-03-10") },
        ]),
      update: (input: { data: { dueAt: Date; graceEndsAt: Date } }) => {
        state.dueAt = input.data.dueAt;
        state.graceEndsAt = input.data.graceEndsAt;
        return Promise.resolve({});
      },
    },
    tontineContribution: {
      updateMany: (input: { where: { status: string }; data: { dueAt: Date } }) => {
        assert.equal(input.where.status, "EXPECTED");
        state.contributionDueAt = input.data.dueAt;
        return Promise.resolve({ count: 2 });
      },
    },
    tontineAudit: {
      create: (input: { data: { action: string; details: unknown } }) => {
        state.audits.push(input.data);
        return Promise.resolve({});
      },
    },
  };
  const service = new TontineService(
    {
      ...database,
      $transaction: async (
        callback: (client: typeof database) => Promise<unknown>,
        options: { isolationLevel: string },
      ) => {
        assert.equal(options.isolationLevel, "Serializable");
        controls.attempts += 1;
        const before = structuredClone(state);
        try {
          const result = await callback(database);
          if (controls.conflicts > 0) {
            controls.conflicts -= 1;
            throw Object.assign(new Error("conflict"), { code: "P2034" });
          }
          return result;
        } catch (error) {
          Object.assign(state, before);
          throw error;
        }
      },
    } as never,
    {
      createWithClient: (
        _client: unknown,
        input: { recipientUserId: string; idempotencyKey: string },
      ) => {
        if (controls.noticeFailure) throw new Error("notification unavailable");
        state.notices.push(input);
        return Promise.resolve({});
      },
    } as never,
    {} as never,
  );
  return { service, state, controls, members, decision };
}
void test("creator proposes lifecycle with immutable audit and notifications, not an immediate state change", async () => {
  for (const action of ["PAUSE", "RESUME", "CANCEL"] as const) {
    const { service, state } = fixture(`LIFECYCLE_${action}`);
    const before = state.groupStatus;
    await service.proposeLifecycle("amina", "tnt_test", action, "2100-01-01T00:00:00Z");
    assert.equal(state.groupStatus, before);
    assert.equal(state.creations, 1);
    assert.equal(state.audits[0]?.action, "tontine.lifecycle.proposed");
    assert.equal(state.notices.length, 2);
  }
});
void test("creator authorization, state and a live duplicate block lifecycle proposals", async () => {
  for (const scenario of ["unauthorized", "stage", "open", "expired"]) {
    const { service, state, controls } = fixture();
    if (scenario === "unauthorized") controls.authorized = false;
    if (scenario === "stage") state.groupStatus = "COMPLETED";
    if (scenario === "open") controls.open = true;
    await assert.rejects(
      service.proposeLifecycle(
        "amina",
        "tnt_test",
        "PAUSE",
        scenario === "expired" ? "2020-01-01" : "2100-01-01",
      ),
    );
    assert.equal(state.creations, 0);
    assert.equal(state.notices.length, 0);
  }
});
void test("lifecycle proposals retry serialization without duplicate audit or notifications", async () => {
  const { service, state, controls } = fixture();
  controls.conflicts = 2;
  await service.proposeLifecycle("amina", "tnt_test", "PAUSE", "2100-01-01");
  assert.equal(controls.attempts, 3);
  assert.equal(state.creations, 1);
  assert.equal(state.audits.length, 1);
  assert.equal(state.notices.length, 2);
});
void test("unanimous lifecycle decisions pause, resume or enter cancellation pending without deleting funds", async () => {
  for (const [type, target] of [
    ["LIFECYCLE_PAUSE", "PAUSED"],
    ["LIFECYCLE_RESUME", "ACTIVE"],
    ["LIFECYCLE_CANCEL", "CANCEL_PENDING"],
  ]) {
    const { service, state } = fixture(type);
    const before = state.groupStatus;
    await service.voteDecision("amina", "tnt_test", "tnd_vote", "APPROVE");
    assert.equal(state.groupStatus, before);
    await service.voteDecision("fatou", "tnt_test", "tnd_vote", "APPROVE");
    assert.equal(state.groupStatus, target);
    assert.equal(state.decisionStatus, "EXECUTED");
    assert.equal(state.notices.length, 2);
    assert.equal(state.audits.at(-1)?.action, "tontine.lifecycle.executed");
  }
});
void test("a refusal or abstention preserves the group and notifies the collective result", async () => {
  for (const choice of ["REJECT", "ABSTAIN"] as const) {
    const { service, state } = fixture();
    await service.voteDecision("amina", "tnt_test", "tnd_vote", "APPROVE");
    await service.voteDecision("fatou", "tnt_test", "tnd_vote", choice);
    assert.equal(state.groupStatus, "ACTIVE");
    assert.equal(state.decisionStatus, "REJECTED");
    assert.equal(state.notices.length, 2);
  }
});
void test("failed notifications or changed group roll back final vote and state", async () => {
  for (const scenario of ["notification", "stage", "claim"]) {
    const { service, state, controls } = fixture();
    await service.voteDecision("amina", "tnt_test", "tnd_vote", "APPROVE");
    if (scenario === "notification") controls.noticeFailure = true;
    if (scenario === "stage") state.groupStatus = "SUSPENDED_RISK";
    if (scenario === "claim") controls.claim = 0;
    await assert.rejects(service.voteDecision("fatou", "tnt_test", "tnd_vote", "APPROVE"));
    assert.equal(state.decisionStatus, "VOTING");
    assert.equal(state.votes.length, 1);
    assert.equal(state.notices.length, 0);
  }
});
void test("future date proposal validates chronology and notifies all members", async () => {
  const { service, state } = fixture("ROUND_DUE_DATE_CHANGE");
  await service.proposeRoundDueDate("amina", "tnt_test", 2, "2099-02-15", "2100-01-01");
  assert.equal(state.creations, 1);
  assert.equal(state.notices.length, 2);
  assert.equal(state.dueAt.toISOString(), "2099-02-10T00:00:00.000Z");
});
void test("date execution preserves grace duration and updates only expected obligations", async () => {
  const { service, state } = fixture("ROUND_DUE_DATE_CHANGE");
  await service.voteDecision("amina", "tnt_test", "tnd_vote", "APPROVE");
  await service.voteDecision("fatou", "tnt_test", "tnd_vote", "APPROVE");
  assert.equal(state.dueAt.toISOString(), "2099-02-15T00:00:00.000Z");
  assert.equal(state.graceEndsAt.toISOString(), "2099-02-17T00:00:00.000Z");
  assert.equal(state.contributionDueAt.toISOString(), state.dueAt.toISOString());
  assert.equal(state.notices.length, 2);
});
void test("opened, engaged, stale, paid or suspended rounds cannot execute a date change", async () => {
  for (const scenario of ["opened", "engaged", "stale", "paid", "stage", "notification"]) {
    const { service, state, controls } = fixture("ROUND_DUE_DATE_CHANGE");
    await service.voteDecision("amina", "tnt_test", "tnd_vote", "APPROVE");
    if (scenario === "opened") controls.opensAt = new Date("2020-01-01");
    if (scenario === "engaged") controls.contributionStatus = "INITIATED";
    if (scenario === "stale") state.dueAt = new Date("2099-02-11");
    if (scenario === "paid") controls.payoutStatus = "PAID";
    if (scenario === "stage") state.groupStatus = "SUSPENDED_RISK";
    if (scenario === "notification") controls.noticeFailure = true;
    await assert.rejects(service.voteDecision("fatou", "tnt_test", "tnd_vote", "APPROVE"));
    assert.equal(state.decisionStatus, "VOTING");
    assert.equal(state.votes.length, 1);
    assert.equal(state.notices.length, 0);
    assert.equal(
      state.dueAt.toISOString(),
      scenario === "stale" ? "2099-02-11T00:00:00.000Z" : "2099-02-10T00:00:00.000Z",
    );
  }
});
