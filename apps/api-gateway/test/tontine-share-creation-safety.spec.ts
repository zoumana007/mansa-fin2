import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";
import type { CreateTontineParticipationShareInput } from "../src/tontine/tontine.service.js";

function fixture() {
  const state = {
    policy: {
      multipleIndividualPartsAllowed: false,
      coOwnedPartsAllowed: true,
      maxPartsPerMember: 3,
    },
    members: [
      { id: "a", status: "ACTIVE", user: { profile: { mansaIdentifier: "amina" } } },
      { id: "b", status: "ACTIVE", user: { profile: { mansaIdentifier: "fatou" } } },
    ],
    existing: [] as { memberId: string; _count: { memberId: number } }[],
    authorized: true,
    amount: 10_000n,
    maxNumber: 4,
    conflicts: 0,
    uniqueConflicts: 0,
    auditAvailable: true,
  };
  const calls = { shares: 0, audits: 0, attempts: 0 };
  let created: unknown;
  let persisted: {
    publicReference: string;
    shareNumber: number;
    payoutMode: string;
    status: string;
    tontineId: string;
  } | null = null;
  let auditDetails: unknown;
  const database = {
    tontine: {
      findFirst: (input: { where: { creatorUserId: string; status: { in: string[] } } }) => {
        assert.equal(input.where.creatorUserId, "creator");
        assert.deepEqual(input.where.status.in, [
          "DRAFT",
          "PENDING_CONFIGURATION",
          "PENDING_MEMBERS",
        ]);
        return Promise.resolve(
          state.authorized
            ? { id: "tontine", sharePolicy: state.policy, contributionAmount: state.amount }
            : null,
        );
      },
    },
    tontineMember: {
      findMany: (input: {
        where: {
          status: { in: string[] };
          user: { profile: { mansaIdentifier: { in: string[] } } };
        };
      }) =>
        Promise.resolve(
          state.members.filter(
            (member) =>
              input.where.status.in.includes(member.status) &&
              input.where.user.profile.mansaIdentifier.in.includes(
                member.user.profile.mansaIdentifier,
              ),
          ),
        ),
    },
    tontineParticipationShareHolder: {
      groupBy: (input: { where: { share: { status: { not: string } } } }) => {
        assert.equal(input.where.share.status.not, "CANCELLED");
        return Promise.resolve(state.existing);
      },
    },
    tontineParticipationShare: {
      findFirst: (input: {
        where: {
          publicReference: string;
          tontine: { publicReference: string; creatorUserId: string };
        };
      }) => {
        assert.equal(input.where.tontine.creatorUserId, "creator");
        assert.equal(input.where.tontine.publicReference, "tnt_ref");
        return Promise.resolve(
          persisted?.publicReference === input.where.publicReference ? persisted : null,
        );
      },
      aggregate: () => Promise.resolve({ _max: { shareNumber: state.maxNumber } }),
      create: (input: {
        data: {
          publicReference: string;
          shareNumber: number;
          payoutMode: string;
          holders: { create: { memberId: string; allocationBps: number }[] };
        };
      }) => {
        created = input.data;
        calls.shares += 1;
        persisted = {
          publicReference: input.data.publicReference,
          shareNumber: input.data.shareNumber,
          payoutMode: input.data.payoutMode,
          status: "PENDING_ACCEPTANCE",
          tontineId: "tontine",
        };
        return Promise.resolve({
          publicReference: input.data.publicReference,
          shareNumber: input.data.shareNumber,
          payoutMode: input.data.payoutMode,
          status: "PENDING_ACCEPTANCE",
        });
      },
    },
    tontineAudit: {
      findFirst: () => Promise.resolve(state.auditAvailable ? { details: auditDetails } : null),
      create: (input: { data: { details: unknown } }) => {
        auditDetails = input.data.details;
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
      calls.attempts += 1;
      if (state.uniqueConflicts > 0) {
        state.uniqueConflicts -= 1;
        return Promise.reject(Object.assign(new Error("unique reference"), { code: "P2002" }));
      }
      if (state.conflicts > 0) {
        state.conflicts -= 1;
        return Promise.reject(Object.assign(new Error("serialization"), { code: "P2034" }));
      }
      return callback(database);
    },
  };
  return {
    service: new TontineService(prisma as never, {} as never, {} as never),
    state,
    calls,
    created: () => created,
  };
}

const individual: CreateTontineParticipationShareInput = {
  payoutMode: "INDIVIDUAL",
  holderHandles: ["amina"],
  allocationBps: [10_000],
};
const shared: CreateTontineParticipationShareInput = {
  payoutMode: "SHARED",
  holderHandles: ["fatou", "amina"],
  allocationBps: [2_500, 7_500],
};

void test("the first individual part is allowed even when multiple individual parts are disabled", async () => {
  const { service, calls } = fixture();
  const result = await service.createParticipationShare("creator", "tnt_ref", individual);
  assert.equal(result.status, "PENDING_ACCEPTANCE");
  assert.equal(result.shareNumber, 5);
  assert.equal(calls.shares, 1);
  assert.equal(calls.audits, 1);
});

void test("disabled multiple parts block a second individual part without writing anything", async () => {
  const { service, state, calls } = fixture();
  state.existing = [{ memberId: "a", _count: { memberId: 1 } }];
  await assert.rejects(
    service.createParticipationShare("creator", "tnt_ref", individual),
    /Multiple tontine parts/,
  );
  assert.equal(calls.shares, 0);
  assert.equal(calls.audits, 0);
});

void test("enabled multiple parts respect the configured cap for every co-holder", async () => {
  const { service, state, calls } = fixture();
  state.policy.multipleIndividualPartsAllowed = true;
  state.existing = [{ memberId: "a", _count: { memberId: 2 } }];
  await service.createParticipationShare("creator", "tnt_ref", individual);
  state.existing = [{ memberId: "b", _count: { memberId: 3 } }];
  await assert.rejects(
    service.createParticipationShare("creator", "tnt_ref", shared),
    /permitted number/,
  );
  assert.equal(calls.shares, 1);
});

void test("shared part creation preserves the handle order and each exact allocation", async () => {
  const { service, created } = fixture();
  await service.createParticipationShare("creator", "tnt_ref", shared);
  const data = created() as { holders: { create: unknown[] } };
  assert.deepEqual(data.holders.create, [
    { memberId: "b", allocationBps: 2_500 },
    { memberId: "a", allocationBps: 7_500 },
  ]);
});

void test("negative, zero, fractional and non-finite allocations never enter a transaction", async () => {
  for (const allocations of [
    [-1, 10_001],
    [0, 10_000],
    [2_500.5, 7_499.5],
    [NaN, 10_000],
    [Infinity, -Infinity],
  ]) {
    const { service, calls } = fixture();
    await assert.rejects(
      service.createParticipationShare("creator", "tnt_ref", {
        ...shared,
        allocationBps: allocations,
      }),
    );
    assert.equal(calls.attempts, 0);
  }
});

void test("invalid modes, duplicate or empty handles and incomplete allocations cannot create a part", async () => {
  for (const input of [
    { ...individual, payoutMode: "OTHER" as never },
    { ...shared, holderHandles: ["amina", "amina"] },
    { ...shared, holderHandles: ["amina", " "] },
    { ...shared, allocationBps: [5_000] },
    { ...shared, allocationBps: [3_000, 6_000] },
  ]) {
    const { service, calls } = fixture();
    await assert.rejects(service.createParticipationShare("creator", "tnt_ref", input));
    assert.equal(calls.shares, 0);
  }
});

void test("removed, suspended, rejected and replaced members cannot be assigned a new part", async () => {
  for (const status of [
    "REMOVED",
    "SUSPENDED",
    "REJECTED",
    "REPLACED",
    "EXIT_REQUESTED",
    "COMPLETED",
  ]) {
    const { service, state, calls } = fixture();
    const member = state.members[0];
    assert.ok(member);
    member.status = status;
    await assert.rejects(
      service.createParticipationShare("creator", "tnt_ref", individual),
      /Every share holder/,
    );
    assert.equal(calls.shares, 0);
  }
});

void test("policy, ownership and indivisible currency checks fail before persisting a part", async () => {
  for (const kind of ["disabledShared", "badCap", "unauthorized", "fractionalMoney"]) {
    const { service, state, calls } = fixture();
    if (kind === "disabledShared") state.policy.coOwnedPartsAllowed = false;
    if (kind === "badCap") state.policy.maxPartsPerMember = 0;
    if (kind === "unauthorized") state.authorized = false;
    if (kind === "fractionalMoney") state.amount = 1n;
    await assert.rejects(service.createParticipationShare("creator", "tnt_ref", shared));
    assert.equal(calls.shares, 0);
    assert.equal(calls.audits, 0);
  }
});

void test("serialization retries preserve one persisted part and one audit", async () => {
  const { service, state, calls } = fixture();
  state.conflicts = 2;
  await service.createParticipationShare("creator", "tnt_ref", shared);
  assert.deepEqual(calls, { attempts: 3, shares: 1, audits: 1 });
});

void test("replaying the same proposal key returns the existing part without another write", async () => {
  const { service, state, calls } = fixture();
  const input = { ...shared, idempotencyKey: "share-proposal-key" };
  const first = await service.createParticipationShare("creator", "tnt_ref", input);
  state.authorized = false; // Replay remains available after configuration is frozen.
  const replay = await service.createParticipationShare("creator", "tnt_ref", input);
  assert.deepEqual(replay, first);
  assert.equal(calls.shares, 1);
  assert.equal(calls.audits, 1);
});

void test("a reused proposal key cannot alter its allocations or holders", async () => {
  const { service, calls } = fixture();
  const input = { ...shared, idempotencyKey: "share-proposal-key" };
  await service.createParticipationShare("creator", "tnt_ref", input);
  for (const changed of [
    { ...input, allocationBps: [5000, 5000] },
    { ...input, holderHandles: ["amina", "fatou"] },
  ])
    await assert.rejects(
      service.createParticipationShare("creator", "tnt_ref", changed),
      /different allocations/,
    );
  assert.equal(calls.shares, 1);
});

void test("invalid proposal keys are rejected before accessing the database", async () => {
  const { service, calls } = fixture();
  for (const idempotencyKey of ["short", "invalid key", "a".repeat(151)])
    await assert.rejects(
      service.createParticipationShare("creator", "tnt_ref", { ...shared, idempotencyKey }),
      /key is invalid/,
    );
  assert.equal(calls.attempts, 0);
});

void test("a concurrent unique claim retries with the same reference and one audit", async () => {
  const { service, state, calls } = fixture();
  state.uniqueConflicts = 1;
  const result = await service.createParticipationShare("creator", "tnt_ref", {
    ...shared,
    idempotencyKey: "share-proposal-key",
  });
  assert.match(result.publicReference, /^tns_[a-f0-9]{40}$/);
  assert.deepEqual(calls, { attempts: 2, shares: 1, audits: 1 });
});

void test("missing audit fingerprint cannot silently validate a replay", async () => {
  const { service, state, calls } = fixture();
  const input = { ...shared, idempotencyKey: "share-proposal-key" };
  await service.createParticipationShare("creator", "tnt_ref", input);
  state.auditAvailable = false;
  await assert.rejects(
    service.createParticipationShare("creator", "tnt_ref", input),
    /different allocations/,
  );
  assert.equal(calls.shares, 1);
});
