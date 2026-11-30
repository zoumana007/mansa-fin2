import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function setup(type = "INITIAL_SHARE_ROTATION") {
  const voters = [{ userId: "amina" }, { userId: "fatou" }];
  const shares = ["one", "two", "three"].map((publicReference) => ({
    publicReference,
    status: "ACTIVE",
  }));
  const rounds = [
    {
      id: "r1",
      beneficiaryParticipationShareId: "s1",
      beneficiaryAllocationSnapshot: [{ memberId: "m1", allocationBps: 10_000 }],
      contributions: [{ status: "EXPECTED" }],
    },
    {
      id: "r2",
      beneficiaryParticipationShareId: "s2",
      beneficiaryAllocationSnapshot: [
        { memberId: "m1", allocationBps: 5_000 },
        { memberId: "m2", allocationBps: 5_000 },
      ],
      contributions: [{ status: "EXPECTED" }],
    },
  ];
  const decision = {
    id: "decision",
    publicReference: "tnd_test",
    status: "VOTING",
    type,
    expiresAt: new Date("2030-01-01"),
    payload:
      type === "INITIAL_SHARE_ROTATION"
        ? { shareReferences: ["three", "one", "two"] }
        : { roundIds: ["r1", "r2"], shareIds: ["s1", "s2"] },
    quorumRule: { eligibleVoterUserIds: ["amina", "fatou"] },
    tontine: {
      id: "tontine",
      status: type === "INITIAL_SHARE_ROTATION" ? "DRAFT" : "ACTIVE",
      members: voters,
    },
  };
  const votes: { voterUserId: string; choice: string }[] = [];
  const audits: { action: string; details: unknown }[] = [];
  const writes: {
    where: { id: string };
    data: { beneficiaryParticipationShareId: string; beneficiaryAllocationSnapshot: unknown };
  }[] = [];
  const database = {
    tontineDecision: {
      findFirst: () => Promise.resolve(decision),
      updateMany: () => Promise.resolve({ count: 1 }),
      update: () => Promise.resolve({}),
    },
    tontineDecisionVote: {
      upsert: (input: { create: { voterUserId: string; choice: string } }) => {
        votes.push(input.create);
        return Promise.resolve({});
      },
      findMany: () => Promise.resolve(votes),
    },
    tontineParticipationShare: { findMany: () => Promise.resolve(shares) },
    tontineRound: {
      findMany: () => Promise.resolve(rounds),
      update: (input: (typeof writes)[number]) => {
        writes.push(input);
        return Promise.resolve({});
      },
    },
    tontineAudit: {
      create: (input: { data: { action: string; details: unknown } }) => {
        audits.push(input.data);
        return Promise.resolve({});
      },
    },
  };
  const service = new TontineService(
    {
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    {} as never,
    {} as never,
  );
  return { service, decision, shares, rounds, writes, audits };
}

void test("two members approve the complete order of three parts without requiring three voters", async () => {
  const { service } = setup();
  const first = await service.voteDecision("amina", "tontine", "tnd_test", "APPROVE");
  assert.equal(first.status, "VOTING");
  assert.equal("votesRequired" in first ? first.votesRequired : 0, 2);
  const second = await service.voteDecision("fatou", "tontine", "tnd_test", "APPROVE");
  assert.equal(second.status, "EXECUTED");
});

void test("changed part set cannot execute a previously proposed order", async () => {
  const { service, shares } = setup();
  await service.voteDecision("amina", "tontine", "tnd_test", "APPROVE");
  shares.push({ publicReference: "four", status: "ACTIVE" });
  await assert.rejects(
    service.voteDecision("fatou", "tontine", "tnd_test", "APPROVE"),
    /changed before approval/,
  );
});

void test("nonmembers cannot vote and expired proposals cannot execute", async () => {
  const { service, decision } = setup();
  await assert.rejects(
    service.voteDecision("outsider", "tontine", "tnd_test", "APPROVE"),
    /Only active members/,
  );
  decision.expiresAt = new Date(0);
  await assert.rejects(service.voteDecision("amina", "tontine", "tnd_test", "APPROVE"), /expired/);
});

void test("share permutation moves shared allocations with the beneficiary and not the contributions", async () => {
  const { service, rounds, writes, audits } = setup("SHARE_ROTATION_SWAP");
  await service.voteDecision("amina", "tontine", "tnd_test", "APPROVE");
  await service.voteDecision("fatou", "tontine", "tnd_test", "APPROVE");
  const [first, second] = rounds;
  assert.ok(first && second);
  assert.deepEqual(writes, [
    {
      where: { id: "r1" },
      data: {
        beneficiaryParticipationShareId: "s2",
        beneficiaryAllocationSnapshot: second.beneficiaryAllocationSnapshot,
      },
    },
    {
      where: { id: "r2" },
      data: {
        beneficiaryParticipationShareId: "s1",
        beneficiaryAllocationSnapshot: first.beneficiaryAllocationSnapshot,
      },
    },
  ]);
  const proof = audits.find((audit) => audit.action === "tontine.share_rotation.swap_executed")
    ?.details as { approvedBy: string[]; before: unknown; after: unknown; executedAt: string };
  assert.deepEqual(proof.approvedBy, ["amina", "fatou"]);
  assert.deepEqual(proof.before, [
    { roundId: "r1", shareId: "s1" },
    { roundId: "r2", shareId: "s2" },
  ]);
  assert.deepEqual(proof.after, [
    { roundId: "r1", shareId: "s2" },
    { roundId: "r2", shareId: "s1" },
  ]);
  assert.ok(Number.isFinite(Date.parse(proof.executedAt)));
});

void test("a contribution started since the proposal prevents share permutation", async () => {
  const { service, rounds, writes } = setup("SHARE_ROTATION_SWAP");
  await service.voteDecision("amina", "tontine", "tnd_test", "APPROVE");
  const contribution = rounds[0]?.contributions[0];
  assert.ok(contribution);
  contribution.status = "INITIATED";
  await assert.rejects(
    service.voteDecision("fatou", "tontine", "tnd_test", "APPROVE"),
    /can no longer be applied/,
  );
  assert.equal(writes.length, 0);
});
