import assert from "node:assert/strict";
import test from "node:test";
import { assessTontineBeneficiaries } from "../src/tontine/tontine-beneficiary-policy.js";
import { TontineService } from "../src/tontine/tontine.service.js";

function at<T>(items: T[], index: number): T {
  const item = items[index];
  assert.ok(item);
  return item;
}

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
      {
        publicReference: "c1",
        status: "CONFIRMED",
        amountBase: 10_000n,
        amountDue: 10_000n,
        dueAt: new Date(0),
        confirmedAt: new Date(0) as Date | null,
        sourceWallet: { ledgerAccountId: "source1" },
        ledgerTransactionId: "ledger1" as string | null,
      },
      {
        publicReference: "c2",
        status: "CONFIRMED",
        amountBase: 10_000n,
        amountDue: 10_000n,
        dueAt: new Date(0),
        confirmedAt: new Date(0) as Date | null,
        sourceWallet: { ledgerAccountId: "source2" },
        ledgerTransactionId: "ledger2" as string | null,
      },
    ],
    tontine: {
      id: "tontine",
      publicReference: "tnt_ref",
      status: "ACTIVE",
      currencyCode: "XOF",
      collectionLedgerAccountId: "collection",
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
  const controls = { conflicts: 0, attempts: 0, auditFailure: false, notificationFailure: false };
  const postings = roundFixture().contributions.map((item) => ({
    id: item.ledgerTransactionId,
    status: "POSTED",
    type: "TONTINE_CONTRIBUTION",
    businessReference: item.publicReference,
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
    entries: [
      {
        accountId: item.sourceWallet.ledgerAccountId,
        direction: "DEBIT",
        amount: item.amountDue,
        status: "POSTED",
        currencyCode: "XOF",
      },
      {
        accountId: "collection",
        direction: "CREDIT",
        amount: item.amountBase,
        status: "POSTED",
        currencyCode: "XOF",
      },
    ],
  }));
  const database = {
    ledgerTransaction: { findMany: () => Promise.resolve(postings) },
    tontineRound: {
      findFirst: () => Promise.resolve(round),
      updateMany: () => {
        if (claimCount === 1) round.payoutStatus = "PENDING_REVIEW";
        return Promise.resolve({ count: claimCount });
      },
    },
    tontineAudit: {
      create: () => {
        audits += 1;
        if (controls.auditFailure) throw new Error("audit unavailable");
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    ...database,
    $transaction: async (
      callback: (client: typeof database) => Promise<unknown>,
      options: unknown,
    ) => {
      assert.deepEqual(options, { isolationLevel: "Serializable" });
      controls.attempts += 1;
      const before = { status: round.payoutStatus, audits, recipients: [...recipients] };
      try {
        const result = await callback(database);
        if (controls.conflicts > 0) {
          controls.conflicts -= 1;
          throw Object.assign(new Error("serialization conflict"), { code: "P2034" });
        }
        return result;
      } catch (error) {
        round.payoutStatus = before.status;
        audits = before.audits;
        recipients.splice(0, recipients.length, ...before.recipients);
        throw error;
      }
    },
  };
  const service = new TontineService(
    prisma as never,
    {
      createWithClient: (_database: unknown, notification: { recipientUserId: string }) => {
        recipients.push(notification.recipientUserId);
        if (controls.notificationFailure) throw new Error("notification unavailable");
        return Promise.resolve({});
      },
    } as never,
    {} as never,
  );
  return { service, recipients, postings, controls, getAudits: () => audits };
}

void test("shared payout preflight can queue review without executing a distribution", async () => {
  const { service, recipients, getAudits } = serviceFixture();
  const readiness = await service.payoutReadiness("amina-user", "tnt_ref", 1);
  assert.equal(readiness.requirements.beneficiaryKycEligible, true);
  assert.equal(readiness.requirements.beneficiaryAllocationValid, true);
  assert.equal(readiness.requirements.ledgerEvidenceComplete, true);
  assert.equal(readiness.requirements.aggregateMatchesLedger, true);
  assert.equal(readiness.requirements.collectedGrossAmount, 20_000n);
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

void test("references to missing, unrelated, unposted or redirected ledger transactions cannot queue distribution", async () => {
  const mutations: ((postings: ReturnType<typeof serviceFixture>["postings"]) => void)[] = [
    (postings) => {
      postings.pop();
    },
    (postings) => {
      at(postings, 0).businessReference = "unrelated";
    },
    (postings) => {
      at(postings, 0).status = "DRAFT";
    },
    (postings) => {
      at(postings, 0).type = "TRANSFER";
    },
    (postings) => {
      at(postings, 0).countryCode = "FR";
    },
    (postings) => {
      at(postings, 0).currencyCode = "EUR";
    },
    (postings) => {
      at(postings, 0).environment = "PRODUCTION";
    },
    (postings) => {
      at(at(postings, 0).entries, 1).accountId = "another-collection";
    },
    (postings) => {
      at(at(postings, 0).entries, 0).amount = 9_000n;
    },
    (postings) => {
      at(at(postings, 0).entries, 1).status = "PENDING";
    },
  ];
  for (const mutate of mutations) {
    const { service, postings, recipients, getAudits } = serviceFixture();
    mutate(postings);
    const readiness = await service.payoutReadiness("member", "tnt_ref", 1);
    assert.equal(readiness.requirements.ledgerEvidenceComplete, false);
    assert.equal(readiness.requirements.aggregateMatchesLedger, false);
    await assert.rejects(service.requestPayoutReview("creator", "tnt_ref", 1), /preconditions/);
    assert.equal(getAudits(), 0);
    assert.deepEqual(recipients, []);
  }
});

void test("duplicate ledger references, mismatched aggregates and missing confirmation cannot prove collection", async () => {
  const mutations = [
    (round: ReturnType<typeof roundFixture>) => {
      at(round.contributions, 1).ledgerTransactionId = "ledger1";
    },
    (round: ReturnType<typeof roundFixture>) => {
      round.confirmedGrossAmount = 21_000n;
    },
    (round: ReturnType<typeof roundFixture>) => {
      round.expectedGrossAmount = 21_000n;
    },
    (round: ReturnType<typeof roundFixture>) => {
      at(round.contributions, 0).confirmedAt = null;
    },
    (round: ReturnType<typeof roundFixture>) => {
      round.tontine.collectionLedgerAccountId = "incorrect";
    },
    (round: ReturnType<typeof roundFixture>) => {
      round.contributions = [];
      round.expectedGrossAmount = 0n;
      round.confirmedGrossAmount = 0n;
    },
  ];
  for (const mutate of mutations) {
    const round = roundFixture();
    mutate(round);
    const { service } = serviceFixture(round);
    const readiness = await service.payoutReadiness("member", "tnt_ref", 1);
    assert.equal(readiness.requirements.aggregateMatchesLedger, false);
    await assert.rejects(service.requestPayoutReview("creator", "tnt_ref", 1), /preconditions/);
  }
});

void test("suspended, disputed and cancelled groups cannot queue a new distribution review", async () => {
  for (const status of [
    "SUSPENDED_RISK",
    "DISPUTED",
    "CANCEL_PENDING",
    "CANCELLED",
    "COMPLETED",
    "DRAFT",
  ]) {
    const round = roundFixture();
    round.tontine.status = status;
    const { service, recipients, getAudits } = serviceFixture(round);
    const readiness = await service.payoutReadiness("member", "tnt_ref", 1);
    assert.equal(readiness.requirements.groupAllowsDistributionReview, false);
    await assert.rejects(service.requestPayoutReview("creator", "tnt_ref", 1), /preconditions/);
    assert.equal(getAudits(), 0);
    assert.deepEqual(recipients, []);
  }
});

void test("review serialization retries preserve one claim, audit and recipient notification", async () => {
  const round = roundFixture();
  const { service, controls, recipients, getAudits } = serviceFixture(round);
  controls.conflicts = 2;
  assert.equal(
    (await service.requestPayoutReview("amina-user", "tnt_ref", 1)).payoutStatus,
    "PENDING_REVIEW",
  );
  assert.equal(controls.attempts, 3);
  assert.equal(getAudits(), 1);
  assert.deepEqual(recipients.sort(), ["amina-user", "fatou-user"]);
  await service.requestPayoutReview("amina-user", "tnt_ref", 1);
  assert.equal(getAudits(), 1);
  assert.equal(recipients.length, 2);
});

void test("exhausted conflicts and failed side effects rollback the distribution review", async () => {
  for (const failure of ["conflict", "audit", "notification"]) {
    const round = roundFixture();
    const { service, controls, recipients, getAudits } = serviceFixture(round);
    controls.conflicts = failure === "conflict" ? 3 : 0;
    controls.auditFailure = failure === "audit";
    controls.notificationFailure = failure === "notification";
    await assert.rejects(service.requestPayoutReview("amina-user", "tnt_ref", 1));
    assert.equal(controls.attempts, failure === "conflict" ? 3 : 1);
    assert.equal(round.payoutStatus, "NOT_READY");
    assert.equal(getAudits(), 0);
    assert.deepEqual(recipients, []);
  }
});
