import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function setup(rotationMethod = "FIXED_ORDER", accepted = true) {
  const rounds: { data: { beneficiaryParticipationShareId: string; beneficiaryAllocationSnapshot: unknown; expectedGrossAmount: bigint; contributions: { create: { memberId: string; amountBase: bigint }[] } } }[] = [];
  const members = [{ id: "amina", userId: "amina-user" }, { id: "fatou", userId: "fatou-user" }];
  const shares = [
    { id: "s1", publicReference: "tns_one", status: "ACTIVE", holders: [{ memberId: "amina", allocationBps: 10_000, acceptedAt: new Date(0) }] },
    { id: "s2", publicReference: "tns_two", status: "ACTIVE", holders: [{ memberId: "amina", allocationBps: 5_000, acceptedAt: accepted ? new Date(0) : null }, { memberId: "fatou", allocationBps: 5_000, acceptedAt: new Date(0) }] },
  ];
  const tontine = { id: "tontine-id", publicReference: "tnt_reference", status: "DRAFT", rotationMethod, minMemberCount: 2, members, participationShares: shares, startDate: new Date("2030-01-01T00:00:00.000Z"), contributionAmount: 10_000n, frequency: "MONTHLY", countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" };
  const database = {
    tontine: { findFirst: () => Promise.resolve(tontine), updateMany: () => Promise.resolve({ count: 1 }), update: () => Promise.resolve({ publicReference: "tnt_reference", status: "ACTIVE" }) },
    tontineDecision: { findFirst: () => Promise.resolve({ payload: { shareReferences: ["tns_two", "tns_one"] } }) },
    ledgerAccount: { create: () => Promise.resolve({ id: "ledger-id", publicReference: "ledger-reference" }) },
    ledgerAudit: { create: () => Promise.resolve({}) },
    tontineAudit: { create: () => Promise.resolve({}) },
    tontineMember: { update: () => Promise.resolve({}) },
    tontineRuleVersion: { findFirst: () => Promise.resolve({ id: "rule-id", gracePeriodMinutes: 60, frequencyRule: { contributionDueTime: "09:00" } }), update: () => Promise.resolve({}) },
    tontineRound: { create: (input: (typeof rounds)[number]) => { rounds.push(input); return Promise.resolve({}); } },
  };
  const prisma = { ...database, $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database) };
  const service = new TontineService(prisma as never, { createWithClient: () => Promise.resolve({}) } as never, {} as never);
  Object.defineProperty(service, "resolveContributionPricing", { value: () => Promise.resolve({ feeAmount: 0n, taxAmount: 0n, commissionAmount: 0n }) });
  return { service, rounds, tontine, database };
}

void test("activation persists one round per part with aggregated obligations and shared beneficiaries", async () => {
  const { service, rounds } = setup();
  await service.start("creator-id", "tnt_reference");
  assert.equal(rounds.length, 2);
  assert.deepEqual(rounds.map((round) => round.data.beneficiaryParticipationShareId), ["s1", "s2"]);
  for (const round of rounds) {
    assert.equal(round.data.expectedGrossAmount, 20_000n);
    assert.deepEqual(round.data.contributions.create.map(({ memberId, amountBase }) => ({ memberId, amountBase })), [{ memberId: "amina", amountBase: 15_000n }, { memberId: "fatou", amountBase: 5_000n }]);
  }
  assert.deepEqual(rounds.at(1)?.data.beneficiaryAllocationSnapshot, [{ memberId: "amina", allocationBps: 5_000 }, { memberId: "fatou", allocationBps: 5_000 }]);
});

void test("activation follows the approved part order rather than the member order", async () => {
  const { service, rounds } = setup("MEMBER_VOTE_BEFORE_START");
  await service.start("creator-id", "tnt_reference");
  assert.deepEqual(rounds.map((round) => round.data.beneficiaryParticipationShareId), ["s2", "s1"]);
});

void test("activation rejects an unaccepted co-holder before persisting any round", async () => {
  const { service, rounds } = setup("FIXED_ORDER", false);
  await assert.rejects(service.start("creator-id", "tnt_reference"), /requires consent/);
  assert.equal(rounds.length, 0);
});

void test("three parts held by two members create three turns and conserve the gross", async () => {
  const { service, rounds, tontine } = setup();
  tontine.participationShares.push({ id: "s3", publicReference: "tns_three", status: "ACTIVE", holders: [{ memberId: "fatou", allocationBps: 10_000, acceptedAt: new Date(0) }] });
  await service.start("creator-id", "tnt_reference");
  assert.equal(rounds.length, 3);
  for (const round of rounds) {
    assert.equal(round.data.expectedGrossAmount, 30_000n);
    assert.equal(round.data.contributions.create.length, 2);
    assert.equal(round.data.contributions.create.reduce((sum, contribution) => sum + contribution.amountBase, 0n), 30_000n);
  }
});

void test("legacy tontines without explicit parts retain one contribution and turn per member", async () => {
  const { service, rounds, tontine } = setup();
  tontine.participationShares.length = 0;
  await service.start("creator-id", "tnt_reference");
  assert.equal(rounds.length, 2);
  assert.deepEqual(rounds[0]?.data.contributions.create.map((item) => item.amountBase), [10_000n, 10_000n]);
  assert.equal(rounds[0].data.beneficiaryParticipationShareId, null);
});

void test("randomized rotation persists every part exactly once", async () => {
  const { service, rounds } = setup("RANDOMIZED_BEFORE_START");
  await service.start("creator-id", "tnt_reference");
  assert.deepEqual(rounds.map((round) => round.data.beneficiaryParticipationShareId).sort(), ["s1", "s2"]);
});

void test("activation rejects an incomplete accepted rotation", async () => {
  const { service, rounds, database } = setup("MEMBER_VOTE_BEFORE_START");
  database.tontineDecision.findFirst = () => Promise.resolve({ payload: { shareReferences: ["tns_one", "tns_one"] } });
  await assert.rejects(service.start("creator-id", "tnt_reference"), /approved complete share rotation/);
  assert.equal(rounds.length, 0);
});

void test("inactive holders and members without parts prevent activation", async () => {
  const first = setup();
  const holder = first.tontine.participationShares[0]?.holders[0];
  assert.ok(holder);
  holder.memberId = "removed-member";
  await assert.rejects(first.service.start("creator-id", "tnt_reference"), /active eligible holders/);
  const second = setup();
  second.tontine.members.push({ id: "unallocated", userId: "unallocated-user" });
  await assert.rejects(second.service.start("creator-id", "tnt_reference"), /must hold a participation share/);
});

void test("readiness counts parts rather than members", async () => {
  const { service, tontine } = setup();
  for (const member of tontine.members) Object.assign(member, { status: "ACTIVE" });
  tontine.participationShares.push({ id: "s3", publicReference: "tns_three", status: "ACTIVE", holders: [{ memberId: "fatou", allocationBps: 10_000, acceptedAt: new Date(0) }] });
  const readiness = await service.startReadiness("creator-id", "tnt_reference");
  assert.equal(readiness.activeMemberCount, 2);
  assert.equal(readiness.estimatedRoundCount, 3);
  assert.equal(readiness.expectedGrossAmountPerRound, 30_000n);
  assert.equal(readiness.requirements.participationShareSchedulingReady, true);
});
