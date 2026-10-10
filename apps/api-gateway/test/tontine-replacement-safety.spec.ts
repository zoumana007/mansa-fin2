import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";
import { replacementParticipationHash } from "../src/tontine/tontine-replacement-participation.js";
import { replacementCommitmentHash } from "../src/tontine/tontine-replacement-commitment.js";

function fixture() {
  const group = {
    id: "group",
    publicReference: "tnt",
    termsVersion: "v1",
    creatorUserId: "creator",
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "SANDBOX",
    members: [{ userId: "creator" }, { userId: "exiting" }],
    ruleVersions: [],
  };
  const state = {
    authorized: true,
    exitPending: true,
    country: "ML",
    kycStatus: "APPROVED",
    expiry: null as Date | null,
    openProposal: false,
    failures: 0,
    attempts: 0,
    acceptanceRecorded: false,
    acceptedHash: "",
    futureAmount: 10000n,
    renewalCount: 1,
    lastRenewed: false,
    previousHash: null as string | null,
    noticeKeys: [] as string[],
    failAudit: false,
    failNotice: false,
    exitingMemberId: "exiting",
    participationSnapshotHash: replacementParticipationHash([]),
    holdings: [] as Parameters<typeof replacementParticipationHash>[0],
    membership: null as {
      id: string;
      status: string;
      joinedAt: Date;
      termsVersionAccepted: string;
      termsAcceptedAt: Date | null;
    } | null,
  };
  const calls = { decisions: 0, memberships: 0, audits: 0, notices: 0 };
  const database = {
    tontineRound: { findMany: () => Promise.resolve([]) },
    tontineParticipationShareHolder: {
      findMany: (input: {
        where: { memberId: string; share: { tontineId: string; status: string } };
      }) => {
        if ("tontine" in input.where.share) return Promise.resolve([]);
        assert.deepEqual(input.where, {
          memberId: "exiting",
          share: { tontineId: "group", status: "ACTIVE" },
        });
        return Promise.resolve(state.holdings);
      },
    },
    tontineContribution: {
      findMany: (input: { where: { round?: unknown } }) =>
        input.where.round !== undefined
          ? Promise.resolve([
              {
                publicReference: "tnc2",
                amountBase: 10000n,
                amountDue: state.futureAmount,
                dueAt: new Date("2099-01-01"),
                round: { roundNumber: 2 },
              },
            ])
          : Promise.resolve([
              {
                publicReference: "tnc1",
                amountBase: 10000n,
                amountDue: 10000n,
                status: "EXPECTED",
                dueAt: new Date("2020-01-01"),
                confirmedAt: null,
                ledgerTransactionId: null,
                sourceWallet: null,
              },
              {
                publicReference: "tnc2",
                amountBase: 10000n,
                amountDue: 10000n,
                status: "EXPECTED",
                dueAt: new Date("2099-01-01"),
                confirmedAt: null,
                ledgerTransactionId: null,
                sourceWallet: null,
              },
            ]),
    },
    tontine: {
      findFirst: (input: { where: { creatorUserId: string; status: { in: string[] } } }) => {
        assert.equal(input.where.creatorUserId, "creator");
        assert.deepEqual(input.where.status.in, ["ACTIVE", "PAUSED"]);
        return Promise.resolve(state.authorized ? group : null);
      },
    },
    user: {
      findFirst: () =>
        Promise.resolve({
          id: "candidate",
          profile: { mansaIdentifier: "candidate" },
          kycProfile: { countryCode: state.country, expiresAt: state.expiry, level: "L2" },
        }),
    },
    kycProfile: {
      findUnique: () =>
        Promise.resolve({
          status: state.kycStatus,
          countryCode: state.country,
          expiresAt: state.expiry,
          level: "L2",
        }),
    },
    tontineExitRequest: {
      findFirst: (input: { where: { status?: string; member?: { status: string } } }) => {
        if (input.where.status !== undefined) {
          assert.equal(input.where.status, "PENDING");
          assert.equal(input.where.member?.status, "ACTIVE");
        }
        return Promise.resolve(
          state.exitPending
            ? {
                id: "exit",
                status: "PENDING",
                memberId: "exiting",
                assessmentSnapshot: { unsettledContributionAmount: "20000" },
              }
            : null,
        );
      },
    },
    tontineDecision: {
      findFirst: (input: {
        where: { status?: string; tontine?: { status: { in: string[] } } };
      }) => {
        if (input.where.status === "VOTING")
          return Promise.resolve(state.openProposal ? { publicReference: "tnd" } : null);
        if (input.where.status !== undefined)
          assert.deepEqual(input.where.tontine?.status.in, ["ACTIVE", "PAUSED"]);
        return Promise.resolve(
          state.authorized
            ? {
                id: "decision",
                status: "APPROVED",
                payload: {
                  candidateUserId: "candidate",
                  exitRequestReference: "tnx",
                  exitingMemberId: state.exitingMemberId,
                  participationSnapshotHash: state.participationSnapshotHash,
                },
                tontine: group,
              }
            : null,
        );
      },
      create: (input: {
        data: {
          quorumRule: { eligibleVoterUserIds: string[]; requiredApprovals: number };
          payload: { exitAssessment: unknown; participationSnapshotHash: string };
        };
      }) => {
        calls.decisions++;
        assert.deepEqual(input.data.quorumRule.eligibleVoterUserIds, ["creator", "exiting"]);
        assert.equal(input.data.quorumRule.requiredApprovals, 2);
        assert.equal(
          input.data.payload.participationSnapshotHash,
          replacementParticipationHash(state.holdings),
        );
        assert.deepEqual(input.data.payload.exitAssessment, {
          unsettledContributionAmount: "20000",
        });
        return Promise.resolve({
          publicReference: "tnd",
          status: "VOTING",
          type: "MEMBER_REPLACEMENT",
          createdAt: new Date(),
        });
      },
    },
    tontineMember: {
      findUnique: () => Promise.resolve(state.membership),
      updateMany: (input: {
        where: { id: string; status: string; termsAcceptedAt: Date | null };
        data: { termsVersionAccepted: string; termsAcceptedAt: Date };
      }) => {
        assert.equal(input.where.id, "member");
        assert.equal(input.where.status, "REPLACEMENT_PENDING");
        assert.equal(input.where.termsAcceptedAt, state.membership?.termsAcceptedAt);
        if (state.renewalCount === 1) {
          assert.ok(state.membership);
          state.membership = { ...state.membership, ...input.data };
        }
        return Promise.resolve({ count: state.renewalCount });
      },
      create: (input: {
        data: {
          status: string;
          joinedAt: Date;
          termsVersionAccepted: string;
          termsAcceptedAt: Date;
        };
      }) => {
        calls.memberships++;
        assert.equal(input.data.status, "REPLACEMENT_PENDING");
        assert.equal(input.data.termsVersionAccepted, "v1");
        assert.equal(input.data.termsAcceptedAt, input.data.joinedAt);
        state.membership = { id: "member", ...input.data };
        return Promise.resolve(state.membership);
      },
    },
    tontineAudit: {
      create: (input: {
        data: {
          action: string;
          details: {
            commitmentHash?: string;
            previousCommitmentHash?: string | null;
            renewed?: boolean;
          };
        };
      }) => {
        calls.audits++;
        if (state.failAudit) throw new Error("audit unavailable");
        if (input.data.action.endsWith("replacement_terms_accepted"))
          state.acceptanceRecorded = true;
        state.acceptedHash = input.data.details.commitmentHash ?? "";
        state.lastRenewed = input.data.details.renewed ?? false;
        state.previousHash = input.data.details.previousCommitmentHash ?? null;
        return Promise.resolve({ id: "audit" });
      },
      findFirst: (input: {
        where: { actorUserId: string; details: { path: string[]; equals: string } };
        orderBy: unknown;
      }) => {
        assert.equal(input.where.actorUserId, "candidate");
        assert.deepEqual(input.where.details, { path: ["decisionReference"], equals: "tnd" });
        assert.deepEqual(input.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
        return Promise.resolve(
          state.acceptanceRecorded
            ? {
                id: `audit-${String(calls.audits)}`,
                details: { commitmentHash: state.acceptedHash },
              }
            : null,
        );
      },
    },
  };
  const prisma = {
    ...database,
    $transaction: async (
      operation: (client: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      state.attempts++;
      assert.equal(options.isolationLevel, "Serializable");
      if (state.failures-- > 0) throw Object.assign(new Error("conflict"), { code: "P2034" });
      const before = {
        membership: state.membership === null ? null : { ...state.membership },
        acceptedHash: state.acceptedHash,
        acceptanceRecorded: state.acceptanceRecorded,
        lastRenewed: state.lastRenewed,
        previousHash: state.previousHash,
        noticeKeys: [...state.noticeKeys],
        calls: { ...calls },
      };
      try {
        return await operation(database);
      } catch (error) {
        Object.assign(state, {
          membership: before.membership,
          acceptedHash: before.acceptedHash,
          acceptanceRecorded: before.acceptanceRecorded,
          lastRenewed: before.lastRenewed,
          previousHash: before.previousHash,
          noticeKeys: before.noticeKeys,
        });
        Object.assign(calls, before.calls);
        throw error;
      }
    },
  };
  const service = new TontineService(
    prisma as never,
    {
      createWithClient: (_database: unknown, input: { idempotencyKey: string }) => {
        calls.notices++;
        if (state.failNotice) throw new Error("notification unavailable");
        state.noticeKeys.push(input.idempotencyKey);
        return Promise.resolve();
      },
    } as never,
    {} as never,
  );
  const propose = () =>
    service.proposeReplacement("creator", "tnt", "tnx", {
      candidateHandle: "candidate",
      expiresAt: "2099-01-01T00:00:00Z",
    });
  const hash = replacementCommitmentHash(
    {
      tontineReference: "tnt",
      decisionReference: "tnd",
      currencyCode: "XOF",
      candidateUserId: "candidate",
      termsVersion: "v1",
    },
    {
      shares: [],
      obligations: [
        {
          publicReference: "tnc2",
          roundNumber: 2,
          amountBase: 10000n,
          amountDue: 10000n,
          dueAt: new Date("2099-01-01"),
        },
      ],
    },
  );
  const accept = () => service.acceptReplacement("candidate", "tnt", "tnd", "v1", hash);
  return { state, calls, service, propose, accept };
}

void test("proposal captures obligations and unanimous electorate in one serial transaction", async () => {
  const f = fixture();
  await f.propose();
  assert.deepEqual(f.calls, { decisions: 1, memberships: 0, audits: 1, notices: 2 });
});
void test("cancelled exit, unauthorized creator and existing vote prevent new proposals", async () => {
  for (const key of ["exitPending", "authorized", "openProposal"] as const) {
    const f = fixture();
    f.state[key] = key === "openProposal";
    await assert.rejects(f.propose());
    assert.equal(f.calls.decisions, 0);
  }
});
void test("historical membership and expired or foreign KYC cannot be proposed", async () => {
  const f = fixture();
  f.state.membership = {
    id: "old",
    status: "REMOVED",
    joinedAt: new Date(),
    termsVersionAccepted: "v1",
    termsAcceptedAt: null,
  };
  await assert.rejects(f.propose());
  f.state.membership = null;
  f.state.country = "FR";
  await assert.rejects(f.propose());
  f.state.country = "ML";
  f.state.expiry = new Date("2020-01-01");
  await assert.rejects(f.propose());
  assert.equal(f.calls.decisions, 0);
});
void test("acceptance persists consent but never activates or transfers a financial position", async () => {
  const f = fixture();
  const result = await f.accept();
  assert.equal(result.membershipStatus, "REPLACEMENT_PENDING");
  assert.equal(result.executable, false);
  assert.deepEqual(f.calls, { decisions: 0, memberships: 1, audits: 1, notices: 1 });
});
void test("changed future commitments and missing fingerprint cannot persist candidate consent", async () => {
  const f = fixture();
  f.state.futureAmount += 1n;
  await assert.rejects(f.accept(), /commitments changed/);
  await assert.rejects(
    f.service.acceptReplacement("candidate", "tnt", "tnd", "v1", ""),
    /hash is required/,
  );
  assert.equal(f.calls.memberships, 0);
  assert.equal(f.calls.audits, 0);
});
void test("commitments changed after acceptance invalidate readiness and idempotent replay", async () => {
  const f = fixture();
  await f.accept();
  f.state.futureAmount += 1n;
  assert.equal(
    (await f.service.replacementReadiness("creator", "tnt", "tnd")).requirements
      .candidateTermsAccepted,
    false,
  );
  await assert.rejects(f.accept(), /commitments changed/);
  assert.equal(f.calls.memberships, 1);
});
void test("acceptance replay is tied to its decision and retains original timestamps", async () => {
  const f = fixture();
  const original = await f.accept();
  assert.deepEqual(await f.accept(), original);
  assert.deepEqual(f.calls, { decisions: 0, memberships: 1, audits: 1, notices: 1 });
  f.state.acceptanceRecorded = false;
  await assert.rejects(f.accept());
});
void test("explicit renewal appends consent without duplicating membership and restores current readiness", async () => {
  const f = fixture();
  const original = await f.accept();
  const oldHash = f.state.acceptedHash;
  f.state.futureAmount += 1n;
  const current = await f.service.replacementCandidateTerms("candidate", "tnt", "tnd");
  const renew = () =>
    f.service.acceptReplacement("candidate", "tnt", "tnd", "v1", current.commitmentHash);
  const result = await renew();
  assert.equal(result.joinedAt, original.joinedAt);
  assert.equal(result.membershipStatus, "REPLACEMENT_PENDING");
  assert.equal(result.executable, false);
  assert.equal(f.state.lastRenewed, true);
  assert.equal(f.state.previousHash, oldHash);
  assert.equal(f.state.acceptedHash, current.commitmentHash);
  assert.equal(
    (await f.service.replacementReadiness("creator", "tnt", "tnd")).requirements
      .candidateTermsAccepted,
    true,
  );
  assert.deepEqual(await renew(), result);
  assert.deepEqual(f.calls, { decisions: 0, memberships: 1, audits: 2, notices: 2 });
  assert.equal(new Set(f.state.noticeKeys).size, 2);
  assert.ok(f.state.noticeKeys.every((key) => key.length <= 150));
});
void test("legacy recorded consent can only be upgraded through explicit current acceptance", async () => {
  const f = fixture();
  await f.accept();
  f.state.acceptedHash = "";
  assert.equal(
    (await f.service.replacementReadiness("creator", "tnt", "tnd")).requirements
      .candidateTermsAccepted,
    false,
  );
  const current = await f.service.replacementCandidateTerms("candidate", "tnt", "tnd");
  await f.service.acceptReplacement("candidate", "tnt", "tnd", "v1", current.commitmentHash);
  assert.equal(f.state.lastRenewed, true);
  assert.equal(f.calls.memberships, 1);
  assert.equal(f.calls.audits, 2);
  assert.equal(
    (await f.service.replacementReadiness("creator", "tnt", "tnd")).requirements
      .candidateTermsAccepted,
    true,
  );
});
void test("a lost renewal claim cannot append consent or notify the creator", async () => {
  const f = fixture();
  await f.accept();
  const oldHash = f.state.acceptedHash;
  const acceptedAt = f.state.membership?.termsAcceptedAt;
  f.state.futureAmount += 1n;
  f.state.renewalCount = 0;
  const current = await f.service.replacementCandidateTerms("candidate", "tnt", "tnd");
  await assert.rejects(
    f.service.acceptReplacement("candidate", "tnt", "tnd", "v1", current.commitmentHash),
    /changed concurrently/,
  );
  assert.equal(f.state.acceptedHash, oldHash);
  assert.equal(f.state.membership?.termsAcceptedAt, acceptedAt);
  assert.deepEqual(f.calls, { decisions: 0, memberships: 1, audits: 1, notices: 1 });
});
void test("active memberships and missing decision-specific evidence cannot renew consent", async () => {
  for (const kind of ["active", "missing-audit"] as const) {
    const f = fixture();
    await f.accept();
    f.state.futureAmount += 1n;
    if (kind === "active") {
      assert.ok(f.state.membership);
      f.state.membership.status = "ACTIVE";
    } else f.state.acceptanceRecorded = false;
    const current = await f.service.replacementCandidateTerms("candidate", "tnt", "tnd");
    await assert.rejects(
      f.service.acceptReplacement("candidate", "tnt", "tnd", "v1", current.commitmentHash),
    );
    assert.equal(f.calls.audits, 1);
    assert.equal(f.calls.notices, 1);
  }
});
void test("audit or notification failure rolls back the pending consent renewal", async () => {
  for (const failure of ["failAudit", "failNotice"] as const) {
    const f = fixture();
    await f.accept();
    const oldHash = f.state.acceptedHash;
    const oldTime = f.state.membership?.termsAcceptedAt;
    f.state.futureAmount += 1n;
    const current = await f.service.replacementCandidateTerms("candidate", "tnt", "tnd");
    f.state[failure] = true;
    await assert.rejects(
      f.service.acceptReplacement("candidate", "tnt", "tnd", "v1", current.commitmentHash),
      /unavailable/,
    );
    assert.equal(f.state.acceptedHash, oldHash);
    assert.equal(f.state.membership?.termsAcceptedAt, oldTime);
    assert.deepEqual(f.calls, { decisions: 0, memberships: 1, audits: 1, notices: 1 });
    assert.equal(f.state.noticeKeys.length, 1);
  }
});
void test("a return to previously reviewed commitments creates a fresh audit and notification", async () => {
  const f = fixture();
  await f.accept();
  f.state.futureAmount += 1n;
  const changed = await f.service.replacementCandidateTerms("candidate", "tnt", "tnd");
  await f.service.acceptReplacement("candidate", "tnt", "tnd", "v1", changed.commitmentHash);
  f.state.futureAmount -= 1n;
  await f.accept();
  assert.equal(f.calls.memberships, 1);
  assert.equal(f.calls.audits, 3);
  assert.equal(f.calls.notices, 3);
  assert.equal(new Set(f.state.noticeKeys).size, 3);
  assert.equal(f.state.previousHash, changed.commitmentHash);
});
void test("acceptance rejects another candidate, stale terms, cancelled exit and ineligible KYC", async () => {
  const f = fixture();
  await assert.rejects(f.service.acceptReplacement("other", "tnt", "tnd", "v1", "0".repeat(64)));
  await assert.rejects(
    f.service.acceptReplacement("candidate", "tnt", "tnd", "old", "0".repeat(64)),
  );
  f.state.exitPending = false;
  await assert.rejects(f.accept());
  f.state.exitPending = true;
  f.state.kycStatus = "REJECTED";
  await assert.rejects(f.accept());
  f.state.kycStatus = "APPROVED";
  f.state.country = "FR";
  await assert.rejects(f.accept());
  f.state.country = "ML";
  f.state.expiry = new Date("2020-01-01");
  await assert.rejects(f.accept());
  assert.equal(f.calls.memberships, 0);
});
void test("serial retries are bounded for both proposal and acceptance", async () => {
  const f = fixture();
  f.state.failures = 2;
  await f.propose();
  assert.equal(f.state.attempts, 3);
  const g = fixture();
  g.state.failures = 2;
  await g.accept();
  assert.equal(g.state.attempts, 3);
  const blocked = fixture();
  blocked.state.failures = 3;
  await assert.rejects(blocked.accept());
  assert.equal(blocked.state.attempts, 3);
  assert.equal(blocked.calls.memberships, 0);
});
void test("readiness requires current persisted consent and evidence for the same decision", async () => {
  const f = fixture();
  await f.accept();
  const readiness = () => f.service.replacementReadiness("creator", "tnt", "tnd");
  const result = await readiness();
  assert.equal(result.requirements.candidateTermsAccepted, true);
  assert.equal(result.requirements.unresolvedContributionCount, 2);
  assert.equal(result.requirements.participationUnchanged, true);
  assert.equal(result.financialAssessment.unresolvedContributionAmount, "20000");
  assert.equal(result.financialAssessment.overdueContributionAmount, "10000");
  assert.equal(result.financialAssessment.futureContributionAmount, "10000");
  assert.equal(result.requirements.financialSettlementConfirmed, false);
  assert.equal(result.executable, false);
  const membership = f.state.membership;
  assert.ok(membership);
  membership.termsVersionAccepted = "old";
  assert.equal((await readiness()).requirements.candidateTermsAccepted, false);
  membership.termsVersionAccepted = "v1";
  membership.termsAcceptedAt = null;
  assert.equal((await readiness()).requirements.candidateTermsAccepted, false);
  membership.termsAcceptedAt = new Date();
  f.state.acceptanceRecorded = false;
  assert.equal((await readiness()).requirements.candidateTermsAccepted, false);
});
void test("wrong exiting member cannot accept or inspect another member's financial assessment", async () => {
  const f = fixture();
  f.state.exitingMemberId = "different";
  await assert.rejects(f.accept());
  await assert.rejects(f.service.replacementReadiness("creator", "tnt", "tnd"));
  assert.equal(f.calls.memberships, 0);
});
void test("changed participation blocks acceptance and is exposed by readiness without writes", async () => {
  const f = fixture();
  f.state.holdings = [
    {
      share: {
        publicReference: "share",
        payoutMode: "INDIVIDUAL",
        holders: [
          { memberId: "exiting", allocationBps: 10000, acceptedAt: new Date("2026-01-01") },
        ],
      },
    },
  ];
  await assert.rejects(f.accept());
  const result = await f.service.replacementReadiness("creator", "tnt", "tnd");
  assert.equal(result.requirements.participationUnchanged, false);
  assert.equal(result.executable, false);
  assert.equal(f.calls.memberships, 0);
});
void test("legacy decision without allocation fingerprint cannot certify unchanged participation", async () => {
  const f = fixture();
  f.state.participationSnapshotHash = null;
  const result = await f.service.replacementReadiness("creator", "tnt", "tnd");
  assert.equal(result.requirements.participationUnchanged, false);
  assert.equal(result.executable, false);
});
void test("malformed decision identity or fingerprint cannot create a replacement membership", async () => {
  const f = fixture();
  f.state.exitingMemberId = "";
  await assert.rejects(f.accept());
  f.state.exitingMemberId = "exiting";
  f.state.participationSnapshotHash = "bad";
  await assert.rejects(f.accept());
  assert.equal(f.calls.memberships, 0);
});
void test("invalid active part allocations cannot open a replacement vote", async () => {
  const f = fixture();
  f.state.holdings = [
    {
      share: {
        publicReference: "share",
        payoutMode: "INDIVIDUAL",
        holders: [{ memberId: "exiting", allocationBps: 9999, acceptedAt: new Date() }],
      },
    },
  ];
  await assert.rejects(f.propose());
  assert.equal(f.calls.decisions, 0);
  assert.equal(f.calls.audits, 0);
  assert.equal(f.calls.notices, 0);
});
