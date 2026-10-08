import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function setup() {
  const decision = {
    id: "decision",
    publicReference: "tnd_test",
    status: "VOTING",
    type: "MEMBER_REPLACEMENT",
    expiresAt: new Date("2099-01-01"),
    payload: {},
    quorumRule: { eligibleVoterUserIds: ["one", "two"] },
    tontine: { id: "group", creatorUserId: "one", members: [{ userId: "one" }, { userId: "two" }] },
  };
  const state = {
    votes: [{ voterUserId: "two", choice: "REJECT" }],
    audits: 0,
    notifications: 0,
    status: "VOTING",
  };
  const controls = {
    conflicts: 0,
    attempts: 0,
    claim: 1,
    auditFailure: false,
    noticeFailure: false,
  };
  const claims: unknown[] = [];
  const database = {
    tontineDecision: {
      findFirst: (input: {
        where: {
          publicReference: string;
          tontine: {
            publicReference: string;
            members: { some: { userId: string; status: string } };
          };
        };
      }) => {
        assert.equal(input.where.publicReference, "tnd_test");
        assert.equal(input.where.tontine.publicReference, "group");
        assert.ok(input.where.tontine.members.some.userId);
        assert.equal(input.where.tontine.members.some.status, "ACTIVE");
        return Promise.resolve({ ...decision, status: state.status });
      },
      updateMany: (input: { data: { status: string } }) => {
        claims.push(input);
        if (controls.claim === 1) state.status = input.data.status;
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
    tontineAudit: {
      create: () => {
        state.audits += 1;
        if (controls.auditFailure) throw new Error("audit unavailable");
        return Promise.resolve({});
      },
    },
  };
  const service = new TontineService(
    {
      $transaction: async (
        callback: (client: typeof database) => Promise<unknown>,
        options: unknown,
      ) => {
        assert.deepEqual(options, { isolationLevel: "Serializable" });
        controls.attempts += 1;
        const before = structuredClone(state);
        try {
          const result = await callback(database);
          if (controls.conflicts > 0) {
            controls.conflicts -= 1;
            throw Object.assign(new Error("serialization conflict"), { code: "P2034" });
          }
          return result;
        } catch (error) {
          Object.assign(state, before);
          throw error;
        }
      },
    } as never,
    {
      createWithClient: () => {
        state.notifications += 1;
        if (controls.noticeFailure) throw new Error("notification unavailable");
        return Promise.resolve({});
      },
    } as never,
    {} as never,
  );
  return { service, decision, state, controls, claims };
}

void test("changed or duplicated electorates cannot record a vote for any decision type", async () => {
  for (const type of [
    "MEMBER_REPLACEMENT",
    "LIFECYCLE_PAUSE",
    "INITIAL_ROTATION",
    "ROUND_DUE_DATE_CHANGE",
    "SHARE_ROTATION_SWAP",
  ]) {
    for (const invalid of ["added", "removed", "duplicate"]) {
      const { service, decision, state } = setup();
      decision.type = type;
      if (invalid === "added") decision.tontine.members.push({ userId: "three" });
      if (invalid === "removed") decision.tontine.members.pop();
      if (invalid === "duplicate") decision.quorumRule.eligibleVoterUserIds = ["one", "one"];
      await assert.rejects(
        service.voteDecision("one", "group", "tnd_test", "APPROVE"),
        /electorate changed|quorum is invalid/,
      );
      assert.equal(state.audits, 0);
      assert.equal(state.votes.length, 1);
      assert.equal(state.status, "VOTING");
    }
  }
});

void test("rejection requires an unexpired voting claim and a lost claim rolls back the vote", async () => {
  for (const claim of [1, 0]) {
    const { service, state, controls, claims } = setup();
    controls.claim = claim;
    const operation = service.voteDecision("one", "group", "tnd_test", "APPROVE");
    if (claim === 1) assert.equal((await operation).status, "REJECTED");
    else {
      await assert.rejects(operation, /already finalized or expired/);
      assert.equal(state.votes.length, 1);
      assert.equal(state.audits, 0);
    }
    const request = claims[0] as {
      where: { id: string; status: string; expiresAt: { gt: unknown } };
      data: { status: string };
    };
    assert.equal(request.where.id, "decision");
    assert.equal(request.where.status, "VOTING");
    assert.ok(request.where.expiresAt.gt instanceof Date);
    assert.equal(request.data.status, "REJECTED");
  }
});

void test("serialization retry preserves a single vote and audit; exhaustion rolls everything back", async () => {
  for (const conflicts of [2, 3]) {
    const { service, state, controls } = setup();
    controls.conflicts = conflicts;
    const operation = service.voteDecision("one", "group", "tnd_test", "APPROVE");
    if (conflicts === 2) {
      assert.equal((await operation).status, "REJECTED");
      assert.equal(state.votes.length, 2);
      assert.equal(state.audits, 1);
    } else {
      await assert.rejects(
        operation,
        (error: unknown) =>
          typeof error === "object" && error !== null && "code" in error && error.code === "P2034",
      );
      assert.equal(state.status, "VOTING");
      assert.equal(state.votes.length, 1);
      assert.equal(state.audits, 0);
    }
    assert.equal(controls.attempts, 3);
  }
});

void test("approval audit and notification failures rollback finalization and are not retried", async () => {
  for (const failure of ["audit", "notice"]) {
    const { service, state, controls } = setup();
    const previousVote = state.votes[0];
    assert.ok(previousVote);
    previousVote.choice = "APPROVE";
    controls.auditFailure = failure === "audit";
    controls.noticeFailure = failure === "notice";
    await assert.rejects(
      service.voteDecision("one", "group", "tnd_test", "APPROVE"),
      /unavailable/,
    );
    assert.equal(state.status, "VOTING");
    assert.equal(state.votes.length, 1);
    assert.equal(state.audits, 0);
    assert.equal(state.notifications, 0);
    assert.equal(controls.attempts, 1);
  }
});

void test("finalized decisions and nonmembers cannot overwrite votes", async () => {
  for (const status of ["APPROVED", "EXECUTED", "REJECTED", "CANCELLED"]) {
    const { service, state } = setup();
    state.status = status;
    await assert.rejects(
      service.voteDecision("one", "group", "tnd_test", "REJECT"),
      /no longer open/,
    );
    assert.equal(state.votes.length, 1);
  }
  const { service, state } = setup();
  await assert.rejects(
    service.voteDecision("outsider", "group", "tnd_test", "APPROVE"),
    /Only active members/,
  );
  assert.equal(state.audits, 0);
});
