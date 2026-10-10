import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function fixture() {
  const state = { found: true, pending: true, candidate: "candidate" };
  const decision = () => ({
    publicReference: "decision",
    payload: {
      candidateUserId: state.candidate,
      exitingMemberId: "member",
      exitRequestReference: "exit",
    },
    tontine: {
      publicReference: "group",
      name: "Groupe",
      termsVersion: "v1",
      contributionAmount: 10000n,
      currencyCode: "XOF",
      frequency: "MONTHLY",
      startDate: null,
      rotationMethod: "FIXED_ORDER",
      sharePolicy: null,
      deathPolicy: null,
      governancePolicy: null,
      ruleVersions: [],
      members: [],
    },
  });
  const check = (input: {
    where: { payload: { path: string[]; equals: string }; type: string; status: string };
  }) => {
    assert.deepEqual(input.where.payload, { path: ["candidateUserId"], equals: "candidate" });
    assert.equal(input.where.type, "MEMBER_REPLACEMENT");
    assert.equal(input.where.status, "APPROVED");
  };
  const database = {
    tontineAudit: { findFirst: () => Promise.resolve(null) },
    tontineRound: {
      findMany: (input: {
        where: { payoutStatus: string; confirmedGrossAmount: bigint; opensAt: { gt: Date } };
      }) => {
        assert.equal(input.where.payoutStatus, "NOT_READY");
        assert.equal(input.where.confirmedGrossAmount, 0n);
        assert.ok(input.where.opensAt.gt instanceof Date);
        return Promise.resolve([
          {
            roundNumber: 4,
            dueAt: new Date("2099-02-01"),
            opensAt: new Date("2099-01-01"),
            expectedGrossAmount: 40000n,
            beneficiaryParticipationShare: {
              publicReference: "share",
              holders: [{ allocationBps: 2500 }],
            },
          },
        ]);
      },
    },
    tontineParticipationShareHolder: {
      findMany: (input: { where: { memberId: string } }) => {
        assert.equal(input.where.memberId, "member");
        return Promise.resolve([
          {
            allocationBps: 2500,
            share: { publicReference: "share", shareNumber: 2, payoutMode: "SHARED" },
          },
        ]);
      },
    },
    tontineContribution: {
      findMany: (input: {
        where: {
          memberId: string;
          status: string;
          ledgerTransactionId: null;
          round: { opensAt: { gt: Date } };
        };
      }) => {
        assert.equal(input.where.memberId, "member");
        assert.equal(input.where.status, "EXPECTED");
        assert.equal(input.where.ledgerTransactionId, null);
        assert.ok(input.where.round.opensAt.gt instanceof Date);
        return Promise.resolve([
          {
            publicReference: "future",
            amountBase: 2500n,
            amountDue: 2500n,
            dueAt: new Date("2099-01-01"),
            round: { roundNumber: 3 },
          },
        ]);
      },
    },
    tontineDecision: {
      findFirst: (
        input: Parameters<typeof check>[0] & {
          where: { tontine: { publicReference: string; status: { in: string[] } } };
        },
      ) => {
        check(input);
        assert.equal(input.where.tontine.publicReference, "group");
        assert.deepEqual(input.where.tontine.status.in, ["ACTIVE", "PAUSED"]);
        return Promise.resolve(state.found ? decision() : null);
      },
      findMany: (input: Parameters<typeof check>[0]) => {
        check(input);
        return Promise.resolve(state.found ? [decision()] : []);
      },
    },
    tontineExitRequest: {
      findFirst: (input: {
        where: { status: string; member: { id: string; tontine: { publicReference: string } } };
      }) => {
        assert.equal(input.where.status, "PENDING");
        assert.equal(input.where.member.id, "member");
        assert.equal(input.where.member.tontine.publicReference, "group");
        return Promise.resolve(state.pending ? { publicReference: "exit" } : null);
      },
    },
  };
  const prisma = {
    ...database,
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);
  return { state, service };
}
void test("approved replacement candidate reads rules without accessing group history", async () => {
  const { service } = fixture();
  const terms = await service.replacementCandidateTerms("candidate", "group", "decision");
  assert.equal(terms.termsVersion, "v1");
  assert.equal(terms.contribution.amount, 10000n);
  assert.equal(terms.participationPreview.shares[0]?.allocationBps, 2500);
  assert.equal(terms.participationPreview.totalDue, 2500n);
  assert.equal(terms.participationPreview.obligations[0]?.roundNumber, 3);
  assert.equal(terms.participationPreview.executionGuaranteed, false);
  assert.equal(terms.participationPreview.benefits[0]?.allocationBps, 2500);
  assert.equal(terms.participationPreview.benefits[0].expectedGrossAmount, 40000n);
  assert.equal(
    JSON.stringify(terms.participationPreview.benefits, (_key, value: unknown) =>
      typeof value === "bigint" ? value.toString() : value,
    ).includes("holders"),
    false,
  );
  assert.equal(JSON.stringify(terms.participationPreview.shares).includes("member"), false);
  for (const key of [
    "payload",
    "members",
    "votes",
    "ledger",
    "exitingMemberId",
    "candidateUserId",
    "exitAssessment",
  ])
    assert.equal(key in terms, false);
  assert.deepEqual(await service.replacementInvitations("candidate"), [
    { decisionReference: "decision", tontineReference: "group", name: "Groupe" },
  ]);
});
void test("foreign candidate and missing decision cannot expose replacement terms", async () => {
  const { state, service } = fixture();
  state.candidate = "someone-else";
  await assert.rejects(service.replacementCandidateTerms("candidate", "group", "decision"));
  assert.deepEqual(await service.replacementInvitations("candidate"), []);
  state.found = false;
  await assert.rejects(service.replacementCandidateTerms("candidate", "group", "decision"));
});
void test("cancelled exit disappears from candidate invitations and blocks rule access", async () => {
  const { state, service } = fixture();
  state.pending = false;
  await assert.rejects(service.replacementCandidateTerms("candidate", "group", "decision"));
  assert.deepEqual(await service.replacementInvitations("candidate"), []);
});
