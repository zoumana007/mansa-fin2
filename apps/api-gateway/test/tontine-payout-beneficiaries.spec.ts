import assert from "node:assert/strict";
import test from "node:test";
import { assessTontineBeneficiaries } from "../src/tontine/tontine-beneficiary-policy.js";
import { TontineService } from "../src/tontine/tontine.service.js";

function roundFixture() {
  const member = (id: string) => ({
    id,
    userId: `${id}-user`,
    status: "ACTIVE",
    user: { kycProfile: { status: "APPROVED", expiresAt: null as Date | null } },
  });
  return {
    id: "round",
    dueAt: new Date(0),
    payoutStatus: "NOT_READY",
    expectedGrossAmount: 20_000n,
    confirmedGrossAmount: 20_000n,
    beneficiaryMember: null,
    beneficiaryAllocationSnapshot: [
      { memberId: "amina", allocationBps: 7_500 },
      { memberId: "fatou", allocationBps: 2_500 },
    ],
    beneficiaryParticipationShare: {
      status: "ACTIVE",
      holders: [
        { allocationBps: 7_500, acceptedAt: new Date(0) as Date | null, member: member("amina") },
        { allocationBps: 2_500, acceptedAt: new Date(0) as Date | null, member: member("fatou") },
      ],
    },
    contributions: [
      { status: "CONFIRMED", ledgerTransactionId: "ledger1" as string | null },
      { status: "CONFIRMED", ledgerTransactionId: "ledger2" as string | null },
    ],
    tontine: {
      id: "tontine",
      publicReference: "tnt_ref",
      countryCode: "ML",
      environment: "SANDBOX",
    },
  };
}

void test("every accepted shared recipient is KYC checked against the frozen allocation", () => {
  const round = roundFixture();
  assert.deepEqual(assessTontineBeneficiaries(round, new Date()), {
    allocationValid: true,
    kycEligible: true,
    recipientUserIds: ["amina-user", "fatou-user"],
  });
  const holder = round.beneficiaryParticipationShare.holders.at(1);
  assert.ok(holder);
  holder.member.user.kycProfile.expiresAt = new Date(0);
  assert.equal(assessTontineBeneficiaries(round, new Date()).kycEligible, false);
});

void test("changed, duplicate, incomplete or unaccepted shared allocations fail closed", () => {
  for (const mutate of [
    (round: ReturnType<typeof roundFixture>) => {
      round.beneficiaryAllocationSnapshot.pop();
    },
    (round: ReturnType<typeof roundFixture>) => {
      round.beneficiaryAllocationSnapshot.push({ memberId: "amina", allocationBps: 7_500 });
    },
    (round: ReturnType<typeof roundFixture>) => {
      const holder = round.beneficiaryParticipationShare.holders.at(0);
      assert.ok(holder);
      holder.allocationBps = 8_000;
    },
    (round: ReturnType<typeof roundFixture>) => {
      round.beneficiaryParticipationShare.status = "CANCELLED";
    },
    (round: ReturnType<typeof roundFixture>) => {
      const holder = round.beneficiaryParticipationShare.holders.at(0);
      assert.ok(holder);
      holder.acceptedAt = null;
    },
  ]) {
    const round = roundFixture();
    mutate(round);
    const assessment = assessTontineBeneficiaries(round, new Date());
    assert.equal(assessment.allocationValid, false);
    assert.equal(assessment.kycEligible, false);
    assert.deepEqual(assessment.recipientUserIds, []);
  }
});

void test("legacy individual beneficiary remains eligible without a share snapshot", () => {
  const member = roundFixture().beneficiaryParticipationShare.holders.at(0)?.member;
  assert.ok(member);
  const round = {
    beneficiaryMember: member,
    beneficiaryParticipationShare: null,
    beneficiaryAllocationSnapshot: null,
  };
  assert.equal(assessTontineBeneficiaries(round, new Date()).kycEligible, true);
  member.status = "SUSPENDED";
  assert.equal(assessTontineBeneficiaries(round, new Date()).kycEligible, false);
});

function serviceFixture(round = roundFixture(), claimCount = 1) {
  const recipients: string[] = [];
  let audits = 0;
  const database = {
    tontineRound: {
      findFirst: () => Promise.resolve(round),
      updateMany: () => Promise.resolve({ count: claimCount }),
    },
    tontineAudit: {
      create: () => {
        audits += 1;
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    ...database,
    $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const service = new TontineService(
    prisma as never,
    {
      createWithClient: (_database: unknown, notification: { recipientUserId: string }) => {
        recipients.push(notification.recipientUserId);
        return Promise.resolve({});
      },
    } as never,
    {} as never,
  );
  return { service, recipients, getAudits: () => audits };
}

void test("shared payout preflight can queue review without executing a distribution", async () => {
  const { service, recipients, getAudits } = serviceFixture();
  const readiness = await service.payoutReadiness("amina-user", "tnt_ref", 1);
  assert.equal(readiness.requirements.beneficiaryKycEligible, true);
  assert.equal(readiness.requirements.beneficiaryAllocationValid, true);
  assert.equal(readiness.executable, false);
  const review = await service.requestPayoutReview("amina-user", "tnt_ref", 1);
  assert.equal(review.payoutStatus, "PENDING_REVIEW");
  assert.equal(review.executable, false);
  assert.deepEqual(recipients.sort(), ["amina-user", "fatou-user"]);
  assert.equal(getAudits(), 1);
});

void test("suspended recipients prevent review", async () => {
  const round = roundFixture();
  const holder = round.beneficiaryParticipationShare.holders.at(1);
  assert.ok(holder);
  holder.member.status = "SUSPENDED";
  const fixture = serviceFixture(round);
  await assert.rejects(
    fixture.service.requestPayoutReview("creator", "tnt_ref", 1),
    /preconditions/,
  );
  assert.equal(fixture.getAudits(), 0);
  assert.deepEqual(fixture.recipients, []);
});

void test("missing ledger evidence and inconsistent collected amounts prevent review", async () => {
  for (const mutate of [
    (round: ReturnType<typeof roundFixture>) => {
      const contribution = round.contributions.at(0);
      assert.ok(contribution);
      contribution.ledgerTransactionId = null;
    },
    (round: ReturnType<typeof roundFixture>) => {
      round.confirmedGrossAmount = 19_000n;
    },
    (round: ReturnType<typeof roundFixture>) => {
      const contribution = round.contributions.at(0);
      assert.ok(contribution);
      contribution.status = "INITIATED";
    },
  ]) {
    const round = roundFixture();
    mutate(round);
    const fixture = serviceFixture(round);
    await assert.rejects(
      fixture.service.requestPayoutReview("creator", "tnt_ref", 1),
      /preconditions/,
    );
    assert.equal(fixture.getAudits(), 0);
    assert.deepEqual(fixture.recipients, []);
  }
});

void test("retrying an already queued review produces no second audit or notification", async () => {
  const round = roundFixture();
  round.payoutStatus = "PENDING_REVIEW";
  const { service, recipients, getAudits } = serviceFixture(round);
  const result = await service.requestPayoutReview("creator", "tnt_ref", 1);
  assert.equal(result.payoutStatus, "PENDING_REVIEW");
  assert.equal(getAudits(), 0);
  assert.deepEqual(recipients, []);
});

void test("a lost review claim sends no notification and writes no duplicate audit", async () => {
  const { service, recipients, getAudits } = serviceFixture(roundFixture(), 0);
  await assert.rejects(service.requestPayoutReview("creator", "tnt_ref", 1), /already claimed/);
  assert.equal(getAudits(), 0);
  assert.deepEqual(recipients, []);
});
