import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function setup(rotationMethod = "FIXED_ORDER", accepted = true) {
  const rounds: {
    data: {
      beneficiaryParticipationShareId: string;
      opensAt: Date;
      dueAt: Date;
      graceEndsAt: Date | null;
      beneficiaryAllocationSnapshot: unknown;
      expectedGrossAmount: bigint;
      contributions: { create: { memberId: string; amountBase: bigint }[] };
    };
  }[] = [];
  const makeMember = (id: string) => ({
    id,
    userId: `${id}-user`,
    status: "ACTIVE",
    termsVersionAccepted: "v1",
    termsAcceptedAt: new Date(0) as Date | null,
    user: {
      kycProfile: { countryCode: "ML", status: "APPROVED", expiresAt: null as Date | null } as {
        countryCode: string;
        status: string;
        expiresAt: Date | null;
      } | null,
    },
  });
  const members = [makeMember("amina"), makeMember("fatou")];
  const shares = [
    {
      id: "s1",
      publicReference: "tns_one",
      status: "ACTIVE",
      holders: [{ memberId: "amina", allocationBps: 10_000, acceptedAt: new Date(0) }],
    },
    {
      id: "s2",
      publicReference: "tns_two",
      status: "ACTIVE",
      holders: [
        { memberId: "amina", allocationBps: 5_000, acceptedAt: accepted ? new Date(0) : null },
        { memberId: "fatou", allocationBps: 5_000, acceptedAt: new Date(0) },
      ],
    },
  ];
  const tontine = {
    id: "tontine-id",
    publicReference: "tnt_reference",
    termsVersion: "v1",
    status: "DRAFT",
    rotationMethod,
    minMemberCount: 2,
    members,
    participationShares: shares,
    startDate: new Date("2030-01-01T00:00:00.000Z"),
    contributionAmount: 10_000n,
    frequency: "MONTHLY",
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "SANDBOX",
  };
  const database = {
    tontine: {
      findFirst: () => Promise.resolve(tontine),
      updateMany: () => Promise.resolve({ count: 1 }),
      update: () => Promise.resolve({ publicReference: "tnt_reference", status: "ACTIVE" }),
    },
    tontineDecision: {
      findFirst: () => Promise.resolve({ payload: { shareReferences: ["tns_two", "tns_one"] } }),
    },
    ledgerAccount: {
      create: () => Promise.resolve({ id: "ledger-id", publicReference: "ledger-reference" }),
    },
    ledgerAudit: { create: () => Promise.resolve({}) },
    tontineAudit: { create: () => Promise.resolve({}) },
    tontineMember: { update: () => Promise.resolve({}) },
    tontineRuleVersion: {
      findFirst: () =>
        Promise.resolve({
          id: "rule-id",
          gracePeriodMinutes: 60,
          frequencyRule: { contributionDueTime: "09:00" },
        }),
      update: () => Promise.resolve({}),
    },
    tontineRound: {
      create: (input: (typeof rounds)[number]) => {
        rounds.push(input);
        return Promise.resolve({});
      },
    },
  };
  const transactionState = { attempts: 0, conflicts: 0 };
  const prisma = {
    ...database,
    $transaction: (
      callback: (client: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      transactionState.attempts += 1;
      if (transactionState.conflicts > 0) {
        transactionState.conflicts -= 1;
        return Promise.reject(
          Object.assign(new Error("Activation serialization conflict"), { code: "P2034" }),
        );
      }
      return callback(database);
    },
  };
  const service = new TontineService(
    prisma as never,
    { createWithClient: () => Promise.resolve({}) } as never,
    {} as never,
  );
  Object.defineProperty(service, "resolveContributionPricing", {
    value: () => Promise.resolve({ feeAmount: 0n, taxAmount: 0n, commissionAmount: 0n }),
  });
  return { service, rounds, tontine, database, makeMember, transactionState };
}

void test("activation persists one round per part with aggregated obligations and shared beneficiaries", async () => {
  const { service, rounds } = setup();
  await service.start("creator-id", "tnt_reference");
  assert.equal(rounds.length, 2);
  assert.deepEqual(
    rounds.map((round) => round.data.beneficiaryParticipationShareId),
    ["s1", "s2"],
  );
  for (const round of rounds) {
    assert.equal(round.data.expectedGrossAmount, 20_000n);
    assert.deepEqual(
      round.data.contributions.create.map(({ memberId, amountBase }) => ({ memberId, amountBase })),
      [
        { memberId: "amina", amountBase: 15_000n },
        { memberId: "fatou", amountBase: 5_000n },
      ],
    );
  }
  assert.deepEqual(rounds.at(1)?.data.beneficiaryAllocationSnapshot, [
    { memberId: "amina", allocationBps: 5_000 },
    { memberId: "fatou", allocationBps: 5_000 },
  ]);
});

void test("activation follows the approved part order rather than the member order", async () => {
  const { service, rounds } = setup("MEMBER_VOTE_BEFORE_START");
  await service.start("creator-id", "tnt_reference");
  assert.deepEqual(
    rounds.map((round) => round.data.beneficiaryParticipationShareId),
    ["s2", "s1"],
  );
});

void test("activation rejects an unaccepted co-holder before persisting any round", async () => {
  const { service, rounds } = setup("FIXED_ORDER", false);
  await assert.rejects(service.start("creator-id", "tnt_reference"), /requires consent/);
  assert.equal(rounds.length, 0);
});

void test("three parts held by two members create three turns and conserve the gross", async () => {
  const { service, rounds, tontine } = setup();
  tontine.participationShares.push({
    id: "s3",
    publicReference: "tns_three",
    status: "ACTIVE",
    holders: [{ memberId: "fatou", allocationBps: 10_000, acceptedAt: new Date(0) }],
  });
  await service.start("creator-id", "tnt_reference");
  assert.equal(rounds.length, 3);
  for (const round of rounds) {
    assert.equal(round.data.expectedGrossAmount, 30_000n);
    assert.equal(round.data.contributions.create.length, 2);
    assert.equal(
      round.data.contributions.create.reduce(
        (sum, contribution) => sum + contribution.amountBase,
        0n,
      ),
      30_000n,
    );
  }
});

void test("legacy tontines without explicit parts retain one contribution and turn per member", async () => {
  const { service, rounds, tontine } = setup();
  tontine.participationShares.length = 0;
  await service.start("creator-id", "tnt_reference");
  assert.equal(rounds.length, 2);
  assert.deepEqual(
    rounds[0]?.data.contributions.create.map((item) => item.amountBase),
    [10_000n, 10_000n],
  );
  assert.equal(rounds[0].data.beneficiaryParticipationShareId, null);
});

void test("randomized rotation persists every part exactly once", async () => {
  const { service, rounds } = setup("RANDOMIZED_BEFORE_START");
  await service.start("creator-id", "tnt_reference");
  assert.deepEqual(rounds.map((round) => round.data.beneficiaryParticipationShareId).sort(), [
    "s1",
    "s2",
  ]);
});

void test("activation rejects an incomplete accepted rotation", async () => {
  const { service, rounds, database } = setup("MEMBER_VOTE_BEFORE_START");
  database.tontineDecision.findFirst = () =>
    Promise.resolve({ payload: { shareReferences: ["tns_one", "tns_one"] } });
  await assert.rejects(
    service.start("creator-id", "tnt_reference"),
    /approved complete share rotation/,
  );
  assert.equal(rounds.length, 0);
});

void test("inactive holders and members without parts prevent activation", async () => {
  const first = setup();
  const holder = first.tontine.participationShares[0]?.holders[0];
  assert.ok(holder);
  holder.memberId = "removed-member";
  await assert.rejects(
    first.service.start("creator-id", "tnt_reference"),
    /active eligible holders/,
  );
  const second = setup();
  second.tontine.members.push(second.makeMember("unallocated"));
  await assert.rejects(
    second.service.start("creator-id", "tnt_reference"),
    /must hold a participation share/,
  );
});

void test("readiness counts parts rather than members", async () => {
  const { service, tontine } = setup();
  for (const member of tontine.members) Object.assign(member, { status: "ACTIVE" });
  tontine.participationShares.push({
    id: "s3",
    publicReference: "tns_three",
    status: "ACTIVE",
    holders: [{ memberId: "fatou", allocationBps: 10_000, acceptedAt: new Date(0) }],
  });
  const readiness = await service.startReadiness("creator-id", "tnt_reference");
  assert.equal(readiness.activeMemberCount, 2);
  assert.equal(readiness.estimatedRoundCount, 3);
  assert.equal(readiness.expectedGrossAmountPerRound, 30_000n);
  assert.equal(readiness.requirements.participationShareSchedulingReady, true);
  assert.equal(readiness.requirements.currentMemberConsentReady, true);
  assert.equal(readiness.requirements.currentMemberKycReady, true);
});

void test("activation rejects missing or outdated membership consent before claiming the calendar", async () => {
  for (const kind of ["missing", "outdated"]) {
    const { service, tontine, rounds, database } = setup();
    const member = tontine.members[0];
    assert.ok(member);
    if (kind === "missing") member.termsAcceptedAt = null;
    else member.termsVersionAccepted = "v0";
    database.tontine.updateMany = () => {
      throw new Error("Calendar claim must not be attempted");
    };
    await assert.rejects(
      service.start("creator-id", "tnt_reference"),
      /accept current tontine terms/,
    );
    assert.equal(rounds.length, 0);
    const readiness = await service.startReadiness("creator-id", "tnt_reference");
    assert.equal(readiness.requirements.currentMemberConsentReady, false);
  }
});

void test("activation rechecks current KYC instead of trusting the active membership snapshot", async () => {
  for (const kind of ["missing", "expired", "revoked", "foreignCountry"]) {
    const { service, tontine, rounds, database } = setup();
    const member = tontine.members[0];
    assert.ok(member);
    const profile = member.user.kycProfile;
    assert.ok(profile);
    if (kind === "missing") member.user.kycProfile = null;
    if (kind === "expired") profile.expiresAt = new Date(0);
    if (kind === "revoked") profile.status = "REJECTED";
    if (kind === "foreignCountry") profile.countryCode = "FR";
    database.tontine.updateMany = () => {
      throw new Error("Calendar claim must not be attempted");
    };
    await assert.rejects(service.start("creator-id", "tnt_reference"), /current KYC eligibility/);
    assert.equal(rounds.length, 0);
    const readiness = await service.startReadiness("creator-id", "tnt_reference");
    assert.equal(readiness.requirements.currentMemberKycReady, false);
  }
});

void test("legacy member-based calendars also require consent and current KYC", async () => {
  const { service, tontine, rounds } = setup();
  tontine.participationShares.length = 0;
  const member = tontine.members[0];
  assert.ok(member);
  member.termsAcceptedAt = null;
  await assert.rejects(
    service.start("creator-id", "tnt_reference"),
    /accept current tontine terms/,
  );
  assert.equal(rounds.length, 0);
});

void test("a lost activation claim cannot create a collection account or calendar", async () => {
  const { service, database, rounds } = setup();
  database.tontine.updateMany = () => Promise.resolve({ count: 0 });
  database.ledgerAccount.create = () => {
    throw new Error("Ledger account must not be created");
  };
  await assert.rejects(
    service.start("creator-id", "tnt_reference"),
    /activation was already claimed/,
  );
  assert.equal(rounds.length, 0);
});

void test("paused, cancelled and already active tontines cannot generate another calendar", async () => {
  for (const status of ["ACTIVE", "PAUSED", "CANCELLED", "SUSPENDED_RISK", "COMPLETED"]) {
    const { service, tontine, rounds } = setup();
    tontine.status = status;
    await assert.rejects(service.start("creator-id", "tnt_reference"), /current state/);
    assert.equal(rounds.length, 0);
  }
});

void test("activation retries serialization conflicts without duplicating rounds", async () => {
  const { service, rounds, transactionState } = setup();
  transactionState.conflicts = 2;
  await service.start("creator-id", "tnt_reference");
  assert.equal(transactionState.attempts, 3);
  assert.equal(rounds.length, 2);
});

void test("persistent activation conflicts stop without creating a calendar", async () => {
  const { service, rounds, transactionState } = setup();
  transactionState.conflicts = 10;
  await assert.rejects(
    service.start("creator-id", "tnt_reference"),
    /Activation serialization conflict/,
  );
  assert.equal(transactionState.attempts, 3);
  assert.equal(rounds.length, 0);
});

void test("activation persists clamped monthly dates on rounds and every member contribution", async () => {
  const { service, tontine, rounds } = setup();
  tontine.startDate = new Date("2030-01-31T00:00:00Z");
  await service.start("creator-id", "tnt_reference");
  assert.deepEqual(
    rounds.map((round) => round.data.dueAt.toISOString()),
    ["2030-02-28T09:00:00.000Z", "2030-03-31T09:00:00.000Z"],
  );
  assert.equal(rounds[0]?.data.graceEndsAt?.toISOString(), "2030-02-28T10:00:00.000Z");
  for (const round of rounds) {
    for (const contribution of round.data.contributions.create) {
      assert.deepEqual(
        (contribution as typeof contribution & { dueAt: Date }).dueAt,
        round.data.dueAt,
      );
    }
  }
});

void test("invalid stored calendar rules fail before claiming activation or creating a ledger account", async () => {
  for (const kind of ["time", "grace", "custom"]) {
    const { service, tontine, database, rounds } = setup();
    if (kind === "time")
      database.tontineRuleVersion.findFirst = () =>
        Promise.resolve({
          id: "rule-id",
          gracePeriodMinutes: 60,
          frequencyRule: { contributionDueTime: "29:00" },
        });
    if (kind === "grace")
      database.tontineRuleVersion.findFirst = () =>
        Promise.resolve({
          id: "rule-id",
          gracePeriodMinutes: -1,
          frequencyRule: { contributionDueTime: "09:00" },
        });
    if (kind === "custom") tontine.frequency = "CUSTOM_SCHEDULE";
    database.tontine.updateMany = () => {
      throw new Error("Activation claim must not be attempted");
    };
    database.ledgerAccount.create = () => {
      throw new Error("Ledger account must not be created");
    };
    await assert.rejects(
      service.start("creator-id", "tnt_reference"),
      /due time is invalid|grace period is invalid|dedicated calendar workflow/,
    );
    assert.equal(rounds.length, 0);
  }
});
