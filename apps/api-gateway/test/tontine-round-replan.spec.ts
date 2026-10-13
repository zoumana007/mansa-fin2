import assert from "node:assert/strict";
import test from "node:test";
import { TontineRoundReplanService } from "../src/tontine/tontine-round-replan.service.js";
import {
  assertRoundReplanElectorate,
  buildRoundReplan,
  parseRoundReplan,
} from "../src/tontine/tontine-round-replan-policy.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";
const context = { countryCode: "ML", environment: "SANDBOX" };
const policyEvidence = {
  version: 1 as const,
  roundNumber: 1,
  ...context,
  currencyCode: "XOF",
  originalGross: "20000",
  remainingGross: "15000",
  refundedPrincipal: "5000",
  previousDueAt: "2026-01-01T00:00:00.000Z",
  evidenceHash: "a".repeat(64),
};
void test("replan amounts remain within PostgreSQL signed bigint capacity", () => {
  const input = { mode: "REDUCED_PAYOUT" as const, note: "Montant réduit consenti" };
  const largest = buildRoundReplan(
    {
      ...policyEvidence,
      originalGross: "9223372036854775807",
      remainingGross: "9223372036854775806",
      refundedPrincipal: "1",
    },
    input,
    new Date(),
  );
  assert.deepEqual(parseRoundReplan(largest), largest);
  for (const amounts of [
    {
      originalGross: "9223372036854775808",
      remainingGross: "9223372036854775807",
      refundedPrincipal: "1",
    },
    {
      originalGross: "9999999999999999999",
      remainingGross: "9999999999999999998",
      refundedPrincipal: "1",
    },
  ]) {
    assert.throws(() => buildRoundReplan({ ...policyEvidence, ...amounts }, input, new Date()));
    const unsigned = { ...largest, ...amounts };
    const { snapshotHash, ...payload } = unsigned;
    assert.equal(snapshotHash, largest.snapshotHash);
    assert.throws(() =>
      parseRoundReplan({ ...payload, snapshotHash: payoutSnapshotHash(payload) }),
    );
  }
});
void test("replan retains exact gross and refund evidence; reduced amount never changes the date", () => {
  const reduced = buildRoundReplan(
    policyEvidence,
    { mode: "REDUCED_PAYOUT", note: "Montant réduit consenti" },
    new Date(),
  );
  assert.equal(reduced.newDueAt, null);
  assert.equal(reduced.remainingGross, "15000");
  assert.deepEqual(parseRoundReplan(reduced), reduced);
  assert.throws(() =>
    buildRoundReplan(
      policyEvidence,
      { mode: "REDUCED_PAYOUT", newDueAt: "2099-01-01", note: "Motif valide" },
      new Date(),
    ),
  );
  const deferred = buildRoundReplan(
    policyEvidence,
    { mode: "DEFER", newDueAt: "2099-01-01", note: "Report consenti" },
    new Date(),
  );
  assert.equal(deferred.originalGross, "20000");
  assert.equal(deferred.newDueAt, "2099-01-01T00:00:00.000Z");
  assert.deepEqual(parseRoundReplan(deferred), deferred);
  for (const change of [
    { remainingGross: "16000" },
    { mode: "OTHER" },
    { snapshotHash: "b".repeat(64) },
    { reason: "Autre motif" },
  ])
    assert.throws(() => parseRoundReplan({ ...reduced, ...change }));
  assert.throws(() =>
    buildRoundReplan(
      { ...policyEvidence, remainingGross: "0" },
      { mode: "REDUCED_PAYOUT", note: "Motif valide" },
      new Date(),
    ),
  );
  assert.throws(() =>
    buildRoundReplan(
      policyEvidence,
      { mode: "DEFER", newDueAt: "2025-01-01", note: "Motif valide" },
      new Date(),
    ),
  );
});
void test("replan electorate is frozen, unanimous and bounded", () => {
  const quorum = {
    mode: "UNANIMOUS_ACTIVE_MEMBERS",
    eligibleVoterUserIds: ["payer", "creator"],
    requiredApprovals: 2,
  };
  assert.deepEqual(assertRoundReplanElectorate(quorum, ["creator", "payer"]), ["payer", "creator"]);
  for (const changed of [
    { ...quorum, requiredApprovals: 1 },
    { ...quorum, eligibleVoterUserIds: ["payer", "payer"] },
    { ...quorum, mode: "MAJORITY" },
  ])
    assert.throws(() => assertRoundReplanElectorate(changed, ["payer", "creator"]));
  assert.throws(() => assertRoundReplanElectorate(quorum, ["payer", "replacement"]));
});
void test("approved-plan preflight rechecks unanimous votes, scope and actual financial evidence", async () => {
  const f = setup();
  await f.propose("DEFER");
  await f.vote("creator");
  await f.vote("payer");
  assert.ok(f.state.decision);
  const run = () =>
    f.service.approvedPlanWithClient(
      f.database as never,
      "operator",
      "tnt_test",
      f.state.decision?.publicReference ?? "",
      context,
      "tontine.compliance.review",
    );
  assert.equal((await run()).payload.mode, "DEFER");
  f.state.votes[0] = { voterUserId: "creator", choice: "ABSTAIN" };
  await assert.rejects(run(), /consent evidence/);
  f.state.votes[0] = { voterUserId: "creator", choice: "APPROVE" };
  f.controls.balance = 16000n;
  await assert.rejects(run(), /financial evidence changed/);
});
function setup() {
  const group = {
    id: "group",
    status: "ACTIVE",
    ...context,
    currencyCode: "XOF",
    collectionLedgerAccountId: "collection",
    termsVersion: "v1",
    governancePolicy: {},
    members: [{ userId: "creator" }, { userId: "payer" }],
    ruleVersions: [{ id: "rule", version: 1, termsHash: "terms", payoutPolicyRef: "pricing" }],
  };
  const source = {
    id: "round",
    roundNumber: 1,
    dueAt: new Date("2026-01-01"),
    graceEndsAt: null,
    expectedGrossAmount: 20000n,
    confirmedGrossAmount: 20000n,
    payoutStatus: "APPROVED",
    beneficiaryAllocationSnapshot: null,
    beneficiaryParticipationShare: null,
    beneficiaryMember: {
      id: "member",
      userId: "payer",
      status: "ACTIVE",
      user: { kycProfile: { status: "APPROVED", expiresAt: null } },
    },
    contributions: [
      {
        publicReference: "tnc_test",
        status: "CONFIRMED",
        amountBase: 20000n,
        amountDue: 20000n,
        dueAt: new Date("2026-01-01"),
        confirmedAt: new Date("2026-01-01"),
        ledgerTransactionId: "original",
        sourceWallet: { ledgerAccountId: "wallet" },
      },
    ],
  };
  const snapshot = { version: 1 };
  const reservation = {
    amount: 5000n,
    reservedByUserId: "operator",
    status: "PAID",
    snapshotHash: payoutSnapshotHash(snapshot),
    reserveAccountId: "reserve",
    instruction: {
      id: "instruction",
      publicReference: "tnrf_test",
      status: "APPROVED",
      amount: 5000n,
      snapshot,
      snapshotHash: payoutSnapshotHash(snapshot),
      tontineId: "group",
      contribution: {
        tontineId: "group",
        ledgerTransactionId: "original",
        round: { tontineId: "group", roundNumber: 1 },
      },
    },
    reserveAccount: {
      ownerType: "TECHNICAL",
      ownerId: "instruction",
      type: "RESERVE",
      subtype: "TONTINE_REFUND_RESERVE",
      normalBalance: "CREDIT",
      ...context,
      currencyCode: "XOF",
    },
    reservationLedgerTransaction: {
      id: "reservation",
      postedAt: new Date("2026-01-01"),
      createdByUserId: "operator",
      status: "POSTED",
      type: "TONTINE_REFUND_RESERVE",
      businessReference: "tnrf_test",
      parentId: "original",
      ...context,
      currencyCode: "XOF",
      entries: [
        {
          accountId: "collection",
          direction: "DEBIT",
          status: "POSTED",
          amount: 5000n,
          currencyCode: "XOF",
        },
        {
          accountId: "reserve",
          direction: "CREDIT",
          status: "POSTED",
          amount: 5000n,
          currencyCode: "XOF",
        },
      ],
    },
  };
  interface Decision {
    id: string;
    publicReference: string;
    status: string;
    payload: unknown;
    quorumRule: unknown;
    expiresAt: Date;
    proposedByUserId: string;
  }
  const state = {
    decision: null as Decision | null,
    votes: [] as { voterUserId: string; choice: string }[],
    audits: [] as unknown[],
    notices: [] as unknown[],
  };
  const controls = {
    permission: true,
    active: true,
    schema: true,
    disputes: 0,
    balance: 15000n,
    paid: true,
    failNotice: false,
    claims: true,
    conflicts: 0,
    attempts: 0,
    nextDueAt: null as Date | null,
  };
  const database = {
    $queryRaw: () => Promise.resolve([{ available: controls.schema }]),
    roleAssignment: {
      findFirst: () => Promise.resolve(controls.permission ? { id: "role" } : null),
    },
    user: { findFirst: () => Promise.resolve(controls.active ? { id: "actor" } : null) },
    tontine: {
      findFirst: (query: {
        where: {
          publicReference: string;
          countryCode: string;
          environment: string;
          members?: { some: { userId: string } };
        };
      }) => {
        assert.deepEqual(
          Object.keys(query.where).sort(),
          [
            "publicReference",
            "countryCode",
            "environment",
            ...(query.where.members ? ["members"] : []),
          ].sort(),
        );
        return Promise.resolve(
          query.where.publicReference === "tnt_test" &&
            query.where.countryCode === "ML" &&
            query.where.environment === "SANDBOX" &&
            (!query.where.members ||
              group.members.some((item) => item.userId === query.where.members?.some.userId))
            ? group
            : null,
        );
      },
    },
    tontineRound: {
      findFirst: (query: { where: { roundNumber: number } }) =>
        Promise.resolve(query.where.roundNumber === 1 ? source : null),
      findMany: () =>
        Promise.resolve([
          {
            roundNumber: 1,
            payoutStatus: source.payoutStatus,
            confirmedGrossAmount: source.confirmedGrossAmount,
            expectedGrossAmount: source.expectedGrossAmount,
          },
          ...(controls.nextDueAt === null
            ? []
            : [
                {
                  roundNumber: 2,
                  payoutStatus: "NOT_READY",
                  confirmedGrossAmount: 0n,
                  expectedGrossAmount: 20000n,
                  dueAt: controls.nextDueAt,
                },
              ]),
        ]),
    },
    tontineDispute: { count: () => Promise.resolve(controls.disputes) },
    tontineMemberIncident: { count: () => Promise.resolve(0) },
    ledgerTransaction: {
      findMany: () =>
        Promise.resolve([
          {
            id: "original",
            status: "POSTED",
            type: "TONTINE_CONTRIBUTION",
            businessReference: "tnc_test",
            ...context,
            currencyCode: "XOF",
            entries: [
              {
                accountId: "wallet",
                direction: "DEBIT",
                amount: 20000n,
                status: "POSTED",
                currencyCode: "XOF",
              },
              {
                accountId: "collection",
                direction: "CREDIT",
                amount: 20000n,
                status: "POSTED",
                currencyCode: "XOF",
              },
            ],
          },
        ]),
    },
    tontineRefundSettlement: { findMany: () => Promise.resolve([reservation]) },
    ledgerAccount: { findFirst: () => Promise.resolve({ id: "collection" }) },
    ledgerEntry: {
      groupBy: () => Promise.resolve([{ direction: "CREDIT", _sum: { amount: controls.balance } }]),
    },
    tontinePayout: {
      findUnique: () =>
        Promise.resolve({
          publicReference: "tnpay_old",
          status: "APPROVED",
          snapshotHash: "b".repeat(64),
        }),
    },
    tontineDecision: {
      findFirst: () =>
        Promise.resolve(state.decision === null ? null : { ...state.decision, votes: state.votes }),
      create: (query: { data: Decision }) => {
        state.decision = { ...query.data, id: "decision" };
        return Promise.resolve(state.decision);
      },
      updateMany: (query: { data: { status: string } }) => {
        if (state.decision && controls.claims) state.decision.status = query.data.status;
        return Promise.resolve({ count: controls.claims ? 1 : 0 });
      },
    },
    tontineDecisionVote: {
      upsert: (query: { create: { voterUserId: string; choice: string } }) => {
        state.votes = [
          ...state.votes.filter((item) => item.voterUserId !== query.create.voterUserId),
          query.create,
        ];
        return Promise.resolve({});
      },
      findMany: () => Promise.resolve(state.votes),
    },
    tontineAudit: {
      create: (query: unknown) => {
        state.audits.push(query);
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    $transaction: async (run: (client: typeof database) => Promise<unknown>) => {
      controls.attempts += 1;
      if (controls.conflicts-- > 0)
        throw Object.assign(new Error("serialization conflict"), { code: "P2034" });
      const before = structuredClone(state);
      try {
        return await run(database);
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };
  const service = new TontineRoundReplanService(
    prisma as never,
    {
      verifiedRoundRefundsWithClient: () => {
        if (!controls.paid) throw new Error("not paid");
        return Promise.resolve([
          {
            publicReference: "tnrs_test",
            refundReference: "tnrf_test",
            amount: "5000",
            snapshotHash: reservation.snapshotHash,
          },
        ]);
      },
    } as never,
    {
      createWithClient: (_client: unknown, notice: unknown) => {
        if (controls.failNotice) throw new Error("notification failure");
        state.notices.push(notice);
        return Promise.resolve({});
      },
    } as never,
  );
  const propose = async (mode: "DEFER" | "REDUCED_PAYOUT" = "REDUCED_PAYOUT") => {
    const preview = await service.preview("operator", "tnt_test", 1, context);
    return service.propose("operator", "tnt_test", 1, {
      ...context,
      mode,
      note: "Rapprochement financier contrôlé",
      expiresAt: "2099-01-01T00:00:00.000Z",
      expectedEvidenceHash: preview.evidenceHash,
      ...(mode === "DEFER" ? { newDueAt: "2099-02-01T00:00:00.000Z" } : {}),
    });
  };
  const vote = (
    actor: string,
    choice: "APPROVE" | "REJECT" | "ABSTAIN" = "APPROVE",
    hash?: string,
  ) => {
    assert.ok(state.decision);
    return service.vote(actor, "tnt_test", state.decision.publicReference, {
      ...context,
      choice,
      expectedSnapshotHash: hash ?? parseRoundReplan(state.decision.payload).snapshotHash,
    });
  };
  return { service, controls, state, group, source, reservation, propose, vote, database };
}
void test("Control proposal persists separately, replays once, and unanimous consent never changes payout or date", async () => {
  for (const mode of ["DEFER", "REDUCED_PAYOUT"] as const) {
    const f = setup();
    const original = structuredClone(f.source);
    const proposed = await f.propose(mode);
    assert.equal(proposed.status, "VOTING");
    assert.deepEqual(await f.propose(mode), proposed);
    assert.equal(f.state.notices.length, 2);
    assert.equal((await f.vote("creator")).status, "VOTING");
    const approved = await f.vote("payer");
    assert.equal(approved.status, "APPROVED");
    assert.equal(approved.executionAvailable, false);
    assert.equal(approved.requiresNewPayoutReviews, true);
    assert.deepEqual(f.source, original);
    assert.equal(f.state.notices.length, 4);
    assert.equal(
      (await f.service.read("operator", "tnt_test", 1, context))?.publicReference,
      proposed.publicReference,
    );
    await assert.rejects(f.vote("payer"), /closed/);
  }
});
void test("refund evidence, scoped access, live accounts and collection funding block unsafe proposals", async () => {
  for (const mutate of [
    (f: ReturnType<typeof setup>) => {
      f.controls.permission = false;
    },
    (f: ReturnType<typeof setup>) => {
      f.controls.active = false;
    },
    (f: ReturnType<typeof setup>) => {
      f.controls.schema = false;
    },
    (f: ReturnType<typeof setup>) => {
      f.controls.disputes = 1;
    },
    (f: ReturnType<typeof setup>) => {
      f.controls.balance = 14999n;
    },
    (f: ReturnType<typeof setup>) => {
      f.controls.paid = false;
    },
    (f: ReturnType<typeof setup>) => {
      f.source.payoutStatus = "PAID";
    },
    (f: ReturnType<typeof setup>) => {
      f.reservation.amount = 6000n;
    },
    (f: ReturnType<typeof setup>) => {
      const contribution = f.source.contributions[0];
      assert.ok(contribution);
      contribution.status = "PENDING_PAYMENT";
    },
  ]) {
    const f = setup();
    mutate(f);
    await assert.rejects(f.propose());
    assert.equal(f.state.decision, null);
    assert.equal(f.state.notices.length, 0);
  }
  const f = setup();
  await assert.rejects(f.service.preview("operator", "tnt_foreign", 1, context));
  await assert.rejects(
    f.service.preview("operator", "tnt_test", 1, { ...context, countryCode: "FR" }),
  );
  const preview = await f.service.preview("operator", "tnt_test", 1, context);
  await assert.rejects(
    f.service.propose("creator", "tnt_test", 1, {
      ...context,
      mode: "REDUCED_PAYOUT",
      note: "Motif valide",
      expiresAt: "2099-01-01",
      expectedEvidenceHash: preview.evidenceHash,
    }),
    /independent/,
  );
});
void test("a refund-related deferral cannot invert adjacent rounds before proposal or final consent", async () => {
  const f = setup();
  f.controls.nextDueAt = new Date("2099-01-15");
  await assert.rejects(f.propose("DEFER"), /chronology/);
  assert.equal(f.state.decision, null);
  f.controls.nextDueAt = new Date("2099-03-01");
  await f.propose("DEFER");
  await f.vote("creator");
  f.controls.nextDueAt = new Date("2099-01-15");
  await assert.rejects(f.vote("payer"), /chronology/);
  assert.equal(f.state.votes.length, 1);
});
void test("confirmation hash, financial change, electorate change and outsider reject votes transactionally", async () => {
  const f = setup();
  await f.propose();
  await assert.rejects(f.vote("payer", "APPROVE", "b".repeat(64)), /changed since confirmation/);
  assert.equal(f.state.votes.length, 0);
  await assert.rejects(f.vote("outsider"), /unavailable/);
  await f.vote("creator");
  f.controls.balance = 16000n;
  await assert.rejects(f.vote("payer"), /changed before approval/);
  assert.equal(f.state.votes.length, 1);
  assert.equal(f.state.decision?.status, "VOTING");
  f.controls.balance = 15000n;
  f.group.members[1] = { userId: "replacement" };
  await assert.rejects(f.vote("replacement"), /electorate changed/);
  assert.equal(f.state.votes.length, 1);
});
void test("abstention rejects, expiry closes without a vote, and notification failure rolls back proposal", async () => {
  const f = setup();
  await f.propose();
  await f.vote("creator");
  assert.equal((await f.vote("payer", "ABSTAIN")).status, "REJECTED");
  const expired = setup();
  await expired.propose();
  assert.ok(expired.state.decision);
  expired.state.decision.expiresAt = new Date(0);
  assert.equal((await expired.vote("payer")).status, "EXPIRED");
  assert.equal(expired.state.votes.length, 0);
  const failed = setup();
  failed.controls.failNotice = true;
  await assert.rejects(failed.propose());
  assert.equal(failed.state.decision, null);
  assert.equal(failed.state.notices.length, 0);
  const retry = setup();
  retry.controls.conflicts = 2;
  await retry.propose();
  assert.equal(retry.state.notices.length, 2);
});
