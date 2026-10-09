import assert from "node:assert/strict";
import { test } from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function fixture() {
  const state = {
    authorized: true,
    open: false,
    conflicts: 0,
    shares: ["tns_1", "tns_2", "tns_3"].map((publicReference) => ({
      publicReference,
      status: "ACTIVE",
    })),
    members: [{ userId: "amina" }, { userId: "fatou" }],
  };
  const calls = { creates: 0, audits: 0, attempts: 0 };
  let created: unknown;
  const database = {
    tontine: {
      findFirst: (input: { where: { creatorUserId: string; status: { in: string[] } } }) => {
        assert.equal(input.where.creatorUserId, "creator");
        assert.deepEqual(input.where.status.in, ["DRAFT", "READY_TO_START"]);
        return Promise.resolve(
          state.authorized
            ? { id: "group", members: state.members, participationShares: state.shares }
            : null,
        );
      },
    },
    tontineDecision: {
      findFirst: (input: { where: { expiresAt: { gt: Date } } }) => {
        assert.ok(input.where.expiresAt.gt instanceof Date);
        return Promise.resolve(state.open ? { id: "open" } : null);
      },
      create: (input: { data: unknown }) => {
        calls.creates += 1;
        created = input.data;
        return Promise.resolve({
          publicReference: "tnd_created",
          status: "VOTING",
          type: "INITIAL_SHARE_ROTATION",
          createdAt: new Date(),
        });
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
      operation: (client: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      calls.attempts += 1;
      if (state.conflicts > 0) {
        state.conflicts -= 1;
        return Promise.reject(Object.assign(new Error("retry"), { code: "P2034" }));
      }
      return operation(database);
    },
  };
  return {
    state,
    calls,
    created: () => created,
    service: new TontineService(prisma as never, {} as never, {} as never),
  };
}
const expiration = "2030-01-01T00:00:00Z";
const references = ["tns_3", "tns_1", "tns_2"];

void test("initial proposal stores all parts in order and two voters for three parts", async () => {
  const { service, created, calls } = fixture();
  await service.proposeInitialShareRotation("creator", "tnt_test", references, expiration);
  const data = created() as { payload: unknown; quorumRule: unknown };
  assert.deepEqual(data.payload, { shareReferences: references });
  assert.deepEqual(data.quorumRule, {
    mode: "UNANIMOUS_ACTIVE_MEMBERS",
    eligibleVoterUserIds: ["amina", "fatou"],
    requiredApprovals: 2,
  });
  assert.equal(calls.creates, 1);
  assert.equal(calls.audits, 1);
});
void test("partial, duplicated, external or unaccepted parts cannot open a vote", async () => {
  for (const order of [
    [],
    ["tns_1"],
    ["tns_1", "tns_1", "tns_3"],
    ["tns_1", "tns_2", "external"],
  ]) {
    const { service, calls } = fixture();
    await assert.rejects(
      service.proposeInitialShareRotation("creator", "tnt_test", order, expiration),
    );
    assert.equal(calls.creates, 0);
  }
  const { service, state, calls } = fixture();
  const share = state.shares[0];
  assert.ok(share);
  share.status = "PENDING_ACCEPTANCE";
  await assert.rejects(
    service.proposeInitialShareRotation("creator", "tnt_test", references, expiration),
  );
  assert.equal(calls.creates, 0);
});
void test("unauthorized creators, empty electorate and open votes cannot write", async () => {
  for (const kind of ["unauthorized", "empty", "open"]) {
    const { service, state, calls } = fixture();
    if (kind === "unauthorized") state.authorized = false;
    if (kind === "empty") state.members = [];
    if (kind === "open") state.open = true;
    await assert.rejects(
      service.proposeInitialShareRotation("creator", "tnt_test", references, expiration),
    );
    assert.equal(calls.creates, 0);
    assert.equal(calls.audits, 0);
  }
});
void test("serialization conflicts retry without duplicating the proposal", async () => {
  const { service, state, calls } = fixture();
  state.conflicts = 2;
  await service.proposeInitialShareRotation("creator", "tnt_test", references, expiration);
  assert.deepEqual(calls, { creates: 1, audits: 1, attempts: 3 });
});
void test("decision list identifies only the authenticated member’s vote", async () => {
  const records = [
    {
      publicReference: "tnd_test",
      votes: [
        { voterUserId: "amina", choice: "APPROVE" },
        { voterUserId: "fatou", choice: "REJECT" },
      ],
    },
  ];
  const prisma = {
    tontine: { findFirst: () => Promise.resolve({ id: "group" }) },
    tontineDecision: { findMany: () => Promise.resolve(records) },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);
  assert.equal((await service.listDecisions("amina", "tnt_test"))[0]?.myVote, "APPROVE");
  assert.equal((await service.listDecisions("fatou", "tnt_test"))[0]?.myVote, "REJECT");
  assert.equal((await service.listDecisions("moussa", "tnt_test"))[0]?.myVote, null);
});
