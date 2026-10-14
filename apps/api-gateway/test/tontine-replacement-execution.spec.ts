import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { TontineService } from "../src/tontine/tontine.service.js";
import { replacementParticipationHash } from "../src/tontine/tontine-replacement-participation.js";
import { replacementCommitmentHash } from "../src/tontine/tontine-replacement-commitment.js";

function fixture(shared = false) {
  const date = new Date("2026-01-01");
  const state = {
    authorized: true,
    policy: "FUTURE_UNSTARTED_V1",
    decisionStatus: "APPROVED",
    exitStatus: "PENDING",
    oldStatus: "ACTIVE",
    candidateStatus: "REPLACEMENT_PENDING",
    receivedTurnAt: null as Date | null,
    pastOwner: "old",
    futureOwner: "old",
    beneficiary: shared ? null : ("old" as string | null),
    allocations: shared
      ? [
          { memberId: "old", allocationBps: 2500 },
          { memberId: "co", allocationBps: 7500 },
        ]
      : null,
    holderMember: "old",
    oldRotation: shared ? null : (2 as number | null),
    newRotation: null as number | null,
    audits: [] as string[],
    notices: 0,
    review: null as { publicReference: string } | null,
    executedAt: null as Date | null,
    kycStatus: "APPROVED",
    accountStatus: "ACTIVE",
    liveVoters: ["creator", "exiting", "co"],
    voteChoice: "APPROVE",
    pastStatus: "CONFIRMED",
    futureStatus: "EXPECTED",
    futureAmount: 10000n,
    consentHashOverride: null as string | null,
  };
  const control = { failure: "", conflicts: 0, attempts: 0 };
  const group = {
    id: "group",
    status: "ACTIVE",
    creatorUserId: "creator",
    termsVersion: "v1",
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "SANDBOX",
    collectionLedgerAccountId: "collection",
    members: [],
    ruleVersions: [],
  };
  const member = (id: string) => ({
    id,
    userId: id === "old" ? "exiting" : "co",
    status: "ACTIVE",
    user: { kycProfile: { status: "APPROVED", expiresAt: null } },
  });
  const holdings = () =>
    shared
      ? [
          {
            share: {
              publicReference: "share",
              payoutMode: "SHARED",
              holders: [
                { memberId: state.holderMember, allocationBps: 2500, acceptedAt: date },
                { memberId: "co", allocationBps: 7500, acceptedAt: date },
              ],
            },
          },
        ]
      : [];
  const fingerprint = replacementParticipationHash(holdings());
  const commitmentHash = replacementCommitmentHash(
    {
      tontineReference: "tnt",
      decisionReference: "decision-ref",
      currencyCode: "XOF",
      candidateUserId: "candidate",
      termsVersion: "v1",
    },
    {
      shares: shared
        ? [{ publicReference: "share", shareNumber: 1, payoutMode: "SHARED", allocationBps: 2500 }]
        : [],
      obligations: [
        {
          publicReference: "future-ref",
          roundNumber: 2,
          amountBase: 10000n,
          amountDue: 10000n,
          dueAt: new Date("2099-02-01"),
        },
      ],
    },
  );
  const count = (point: string) => (control.failure === point ? 0 : 1);
  const database = {
    tontineDecision: {
      findFirst: (input: { where: { tontine: { creatorUserId?: string } } }) => {
        if (input.where.tontine.creatorUserId !== undefined)
          assert.equal(input.where.tontine.creatorUserId, "creator");
        return Promise.resolve(
          state.authorized
            ? {
                id: "decision",
                status: state.decisionStatus,
                quorumRule: { eligibleVoterUserIds: ["creator", "exiting", "co"] },
                payload: {
                  candidateUserId: "candidate",
                  exitingMemberId: "old",
                  exitRequestReference: "exit",
                  participationSnapshotHash: fingerprint,
                  replacementTransferPolicy: state.policy,
                },
                tontine: group,
              }
            : null,
        );
      },
      updateMany: (input: { where: { status: string }; data: { status: string } }) => {
        assert.equal(input.where.status, "APPROVED");
        const n = count("decision");
        if (n) state.decisionStatus = input.data.status;
        return Promise.resolve({ count: n });
      },
    },
    tontineExitRequest: {
      findFirst: () =>
        Promise.resolve(
          state.exitStatus === "PENDING"
            ? {
                id: "exit",
                memberId: "old",
                status: state.exitStatus,
                assessmentSnapshot: null,
                member: {
                  status: state.oldStatus,
                  role: "MEMBER",
                  receivedTurnAt: state.receivedTurnAt,
                },
              }
            : null,
        ),
      updateMany: () => {
        const n = count("exit");
        if (n) state.exitStatus = "APPROVED";
        return Promise.resolve({ count: n });
      },
    },
    tontineMember: {
      findMany: () => Promise.resolve(state.liveVoters.map((userId) => ({ userId }))),
      findFirst: () =>
        Promise.resolve({
          id: "old",
          userId: "exiting",
          role: "MEMBER",
          receivedTurnAt: state.receivedTurnAt,
          rotationPosition: state.oldRotation,
        }),
      findUnique: () =>
        Promise.resolve({
          id: "new",
          status: state.candidateStatus,
          termsVersionAccepted: "v1",
          termsAcceptedAt: date,
          rotationPosition: state.newRotation,
          user: { status: state.accountStatus },
        }),
      updateMany: (input: {
        where: { id: string };
        data: { status: string; rotationPosition: number | null };
      }) => {
        const old = input.where.id === "old";
        const n = count(old ? "retire" : "activate");
        if (n) {
          if (old) {
            state.oldStatus = input.data.status;
            state.oldRotation = input.data.rotationPosition;
          } else {
            state.candidateStatus = input.data.status;
            state.newRotation = input.data.rotationPosition;
          }
        }
        return Promise.resolve({ count: n });
      },
    },
    kycProfile: {
      findUnique: () =>
        Promise.resolve({ status: state.kycStatus, countryCode: "ML", expiresAt: null }),
    },
    tontineDecisionVote: {
      findMany: () =>
        Promise.resolve(
          ["creator", "exiting", "co"].map((voterUserId) => ({
            voterUserId,
            choice: state.voteChoice,
          })),
        ),
    },
    tontineParticipationShareHolder: {
      count: () => Promise.resolve(shared ? 1 : 0),
      findMany: (input: { select: { share?: unknown }; where: { share: { tontine?: unknown } } }) =>
        Promise.resolve(
          input.where.share.tontine !== undefined
            ? shared
              ? [
                  {
                    allocationBps: 2500,
                    share: { publicReference: "share", shareNumber: 1, payoutMode: "SHARED" },
                  },
                ]
              : []
            : input.select.share === undefined
              ? shared
                ? [{ id: "holder", shareId: "share-id", allocationBps: 2500, acceptedAt: date }]
                : []
              : holdings(),
        ),
      updateMany: (input: { data: { memberId: string } }) => {
        const n = count("holder");
        if (n) state.holderMember = input.data.memberId;
        return Promise.resolve({ count: n });
      },
    },
    tontineContribution: {
      count: () => Promise.resolve(0),
      findMany: (input: { where: { round?: unknown } }) =>
        input.where.round !== undefined
          ? Promise.resolve([
              {
                publicReference: "future-ref",
                roundNumber: 2,
                amountBase: 10000n,
                amountDue: state.futureAmount,
                dueAt: new Date("2099-02-01"),
                round: { roundNumber: 2 },
              },
            ])
          : Promise.resolve([
              {
                id: "past",
                publicReference: "past-ref",
                status: state.pastStatus,
                amountBase: 10000n,
                amountDue: 10000n,
                dueAt: new Date("2020-01-01"),
                confirmedAt: date,
                ledgerTransactionId: "ledger",
                idempotencyKey: "past",
                sourceWalletId: "wallet",
                paymentIntentReference: null,
                pricingSnapshot: {},
                sourceWallet: { ledgerAccountId: "source" },
                round: { opensAt: new Date("2020-01-01") },
              },
              {
                id: "future",
                publicReference: "future-ref",
                status: state.futureStatus,
                amountBase: 10000n,
                amountDue: 10000n,
                dueAt: new Date("2099-02-01"),
                confirmedAt: null,
                ledgerTransactionId: null,
                idempotencyKey: null,
                sourceWalletId: null,
                paymentIntentReference: null,
                pricingSnapshot: null,
                sourceWallet: null,
                round: { opensAt: new Date("2099-01-01") },
              },
            ]),
      updateMany: (input: {
        where: {
          id: { in: string[] };
          memberId: string;
          status: string;
          round: { opensAt: { gt: Date } };
        };
        data: { memberId: string };
      }) => {
        assert.deepEqual(input.where.id.in, ["future"]);
        assert.equal(input.where.memberId, "old");
        assert.equal(input.where.status, "EXPECTED");
        assert.ok(input.where.round.opensAt.gt instanceof Date);
        const n = count("contribution");
        if (n) state.futureOwner = input.data.memberId;
        return Promise.resolve({ count: n });
      },
    },
    tontineRound: {
      findMany: (input: { where: { opensAt?: unknown } }) =>
        input.where.opensAt !== undefined
          ? Promise.resolve([])
          : Promise.resolve([
              {
                id: "round",
                opensAt: new Date("2099-01-01"),
                payoutStatus: "NOT_READY",
                confirmedGrossAmount: 0n,
                beneficiaryMemberId: state.beneficiary,
                beneficiaryParticipationShareId: shared ? "share-id" : null,
                beneficiaryAllocationSnapshot: state.allocations,
                beneficiaryMember: shared ? null : member("old"),
                beneficiaryParticipationShare: shared
                  ? {
                      status: "ACTIVE",
                      holders: [
                        { allocationBps: 2500, acceptedAt: date, member: member("old") },
                        { allocationBps: 7500, acceptedAt: date, member: member("co") },
                      ],
                    }
                  : null,
                contributions: [
                  { status: "EXPECTED", ledgerTransactionId: null, idempotencyKey: null },
                ],
              },
            ]),
      updateMany: (input: {
        data: {
          beneficiaryMemberId: string | null;
          beneficiaryAllocationSnapshot?: typeof state.allocations;
        };
      }) => {
        const n = count("round");
        if (n) {
          state.beneficiary = input.data.beneficiaryMemberId;
          if (input.data.beneficiaryAllocationSnapshot !== undefined)
            state.allocations = input.data.beneficiaryAllocationSnapshot;
        }
        return Promise.resolve({ count: n });
      },
    },
    ledgerTransaction: {
      findMany: () =>
        Promise.resolve([
          {
            id: "ledger",
            status: "POSTED",
            type: "TONTINE_CONTRIBUTION",
            businessReference: "past-ref",
            countryCode: "ML",
            currencyCode: "XOF",
            environment: "SANDBOX",
            entries: [
              {
                accountId: "source",
                direction: "DEBIT",
                amount: 10000n,
                status: "POSTED",
                currencyCode: "XOF",
              },
              {
                accountId: "collection",
                direction: "CREDIT",
                amount: 10000n,
                status: "POSTED",
                currencyCode: "XOF",
              },
            ],
          },
        ]),
    },
    tontineAudit: {
      findFirst: (input: { where: { action: string } }) =>
        Promise.resolve(
          input.where.action === "tontine.member.replacement_executed"
            ? state.executedAt === null
              ? null
              : { createdAt: state.executedAt }
            : {
                id: "consent",
                details: { commitmentHash: state.consentHashOverride ?? commitmentHash },
              },
        ),
      create: (input: {
        data: { action: string; createdAt?: Date; details: { executedAt?: string } };
      }) => {
        if (control.failure === "audit") throw new Error("audit unavailable");
        state.audits.push(input.data.action);
        if (input.data.details.executedAt !== undefined) {
          assert.ok(input.data.createdAt instanceof Date);
          assert.equal(input.data.createdAt.toISOString(), input.data.details.executedAt);
          state.executedAt = input.data.createdAt;
        }
        return Promise.resolve({});
      },
    },
    tontineDispute: {
      findFirst: () => Promise.resolve(state.review),
      create: () => {
        state.review = { publicReference: "review" };
        return Promise.resolve(state.review);
      },
    },
  };
  const prisma = {
    $transaction: async (
      operation: (db: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      control.attempts++;
      assert.equal(options.isolationLevel, "Serializable");
      if (control.conflicts-- > 0) throw Object.assign(new Error("conflict"), { code: "P2034" });
      const before = structuredClone(state);
      try {
        return await operation(database);
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };
  const service = new TontineService(
    prisma as never,
    {
      createWithClient: () => {
        if (control.failure === "notification") throw new Error("notification unavailable");
        state.notices++;
        return Promise.resolve();
      },
    } as never,
    {} as never,
  );
  const execute = () => service.executeReplacement("creator", "tnt", "decision-ref");
  const readiness = () => service.replacementReadiness("creator", "tnt", "decision-ref");
  return { state, control, execute, readiness };
}
void test("replacement execution route requires MFA and exposes no client settlement DTO", () => {
  const controller = readFileSync(
    new URL("../src/tontine/tontine.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    controller,
    /@Post\(":publicReference\/replacement-decisions\/:decisionReference\/execute"\)\s+@RequireMfa\(\)/,
  );
  const execute = controller.slice(
    controller.indexOf("  executeReplacement("),
    controller.indexOf(
      '  @Get(":publicReference/replacement-decisions/:decisionReference/readiness")',
    ),
  );
  assert.doesNotMatch(execute, /@Body/);
});

void test("changed future obligation invalidates recorded consent and blocks execution without writes", async () => {
  const f = fixture();
  f.state.futureAmount += 1n;
  assert.equal((await f.readiness()).requirements.candidateTermsAccepted, false);
  await assert.rejects(f.execute(), /commitments changed since consent/);
  assert.equal(f.state.decisionStatus, "APPROVED");
  assert.equal(f.state.oldStatus, "ACTIVE");
  assert.equal(f.state.futureOwner, "old");
  assert.equal(f.state.audits.length, 0);
});
void test("legacy consent without a financial fingerprint cannot authorize replacement", async () => {
  const f = fixture();
  f.state.consentHashOverride = "";
  assert.equal((await f.readiness()).requirements.candidateTermsAccepted, false);
  await assert.rejects(f.execute(), /commitments changed since consent/);
  assert.equal(f.state.decisionStatus, "APPROVED");
  assert.equal(f.state.futureOwner, "old");
  assert.equal(f.state.audits.length, 0);
});
void test("execution transfers only untouched future obligations and leaves settled history with the exiting member", async () => {
  const f = fixture();
  const result = await f.execute();
  assert.equal(result.status, "EXECUTED");
  assert.equal(f.state.pastOwner, "old");
  assert.equal(f.state.futureOwner, "new");
  assert.equal(f.state.oldStatus, "REPLACED");
  assert.equal(f.state.candidateStatus, "ACTIVE");
  assert.equal(f.state.exitStatus, "APPROVED");
  assert.equal(f.state.beneficiary, "new");
  assert.equal(f.state.oldRotation, null);
  assert.equal(f.state.newRotation, 2);
  assert.equal(f.state.notices, 3);
  assert.deepEqual(f.state.audits, ["tontine.member.replacement_executed"]);
});
void test("shared transfer preserves the coholder, percentages and aggregate obligation", async () => {
  const f = fixture(true);
  await f.execute();
  assert.deepEqual(f.state.allocations, [
    { memberId: "new", allocationBps: 2500 },
    { memberId: "co", allocationBps: 7500 },
  ]);
  assert.equal(f.state.holderMember, "new");
  assert.equal(f.state.pastOwner, "old");
});
void test("execution replay preserves the original date without duplicate audit or notifications", async () => {
  const f = fixture();
  const first = await f.execute();
  assert.deepEqual(await f.execute(), first);
  assert.equal(f.state.notices, 3);
  assert.equal(f.state.audits.length, 1);
});
void test("every lost claim or failed side effect rolls back the complete replacement", async () => {
  for (const point of [
    "decision",
    "retire",
    "activate",
    "contribution",
    "round",
    "holder",
    "exit",
    "audit",
    "notification",
  ]) {
    const f = fixture(true);
    f.control.failure = point;
    await assert.rejects(f.execute());
    assert.equal(f.state.decisionStatus, "APPROVED", point);
    assert.equal(f.state.oldStatus, "ACTIVE", point);
    assert.equal(f.state.futureOwner, "old", point);
    assert.equal(f.state.holderMember, "old", point);
    assert.equal(f.state.exitStatus, "PENDING", point);
    assert.equal(f.state.notices, 0, point);
    assert.equal(f.state.audits.length, 0, point);
  }
});
void test("received benefit and legacy policy route to one review case without financial changes", async () => {
  for (const legacy of [false, true]) {
    const f = fixture();
    if (legacy) f.state.policy = "old";
    else f.state.receivedTurnAt = new Date();
    const first = await f.execute();
    assert.equal(first.status, "REQUIRES_MANUAL_REVIEW");
    assert.deepEqual(await f.execute(), first);
    assert.equal(f.state.oldStatus, "ACTIVE");
    assert.equal(f.state.futureOwner, "old");
    assert.equal(f.state.exitStatus, "PENDING");
    assert.equal(f.state.audits.length, 1);
  }
});
void test("unsettled past debt, unauthorized callers and invalid candidate KYC cannot execute", async () => {
  const f = fixture();
  f.state.pastStatus = "LATE";
  await assert.rejects(f.execute());
  f.state.pastStatus = "CONFIRMED";
  f.state.authorized = false;
  await assert.rejects(f.execute());
  f.state.authorized = true;
  f.state.kycStatus = "REJECTED";
  await assert.rejects(f.execute());
  f.state.kycStatus = "APPROVED";
  f.state.accountStatus = "SUSPENDED";
  await assert.rejects(f.execute());
  assert.equal(f.state.audits.length, 0);
  assert.equal(f.state.oldStatus, "ACTIVE");
});
void test("serialization retry is bounded and does not duplicate execution", async () => {
  const f = fixture();
  f.control.conflicts = 2;
  await f.execute();
  assert.equal(f.control.attempts, 3);
  assert.equal(f.state.audits.length, 1);
  const blocked = fixture();
  blocked.control.conflicts = 3;
  await assert.rejects(blocked.execute());
  assert.equal(blocked.control.attempts, 3);
  assert.equal(blocked.state.futureOwner, "old");
});
void test("readiness uses the same policy and positions without mutating anything", async () => {
  for (const shared of [false, true]) {
    const f = fixture(shared);
    const result = await f.readiness();
    assert.equal(result.executable, true);
    assert.equal(result.requirements.financialSettlementConfirmed, true);
    assert.equal(result.requirements.positionEvidenceComplete, true);
    assert.equal(f.state.futureOwner, "old");
    assert.equal(f.state.oldStatus, "ACTIVE");
    assert.equal(f.state.audits.length, 0);
    f.state.receivedTurnAt = new Date();
    const blocked = await f.readiness();
    assert.equal(blocked.executable, false);
    assert.equal(blocked.requirements.manualReviewRequired, true);
  }
});
void test("changed electorate or unapproved votes invalidate readiness and execution", async () => {
  const f = fixture();
  f.state.liveVoters.push("new-member");
  assert.equal((await f.readiness()).executable, false);
  await assert.rejects(f.execute());
  f.state.liveVoters.pop();
  f.state.voteChoice = "REJECT";
  assert.equal((await f.readiness()).executable, false);
  await assert.rejects(f.execute());
  assert.equal(f.state.futureOwner, "old");
  assert.equal(f.state.audits.length, 0);
});
