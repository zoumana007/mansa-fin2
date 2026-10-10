import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  ClientTontineDecisionRecord,
  ClientTontineReplacementReadiness,
} from "../src/api/tontines";
import { validTontineReplacementReadiness } from "../src/api/tontines";
import {
  loadTontineReplacement,
  prepareReplacement,
  replacementCanVote,
  replacementExecutable,
  replacementPayload,
  submitReplacementExecution,
  submitReplacementProposal,
  submitReplacementVote,
  type TontineReplacementContext,
} from "../src/services/tontine-replacement";
const session = {
  apiBaseUrl: "https://api.example.test",
  accessToken: "test",
  payerWalletId: "wallet",
};
function context(): TontineReplacementContext {
  return {
    detail: {
      publicReference: "group",
      name: "Groupe",
      description: null,
      type: "FAMILY_TONTINE",
      status: "ACTIVE",
      countryCode: "ML",
      currencyCode: "XOF",
      contributionAmount: "10000",
      frequency: "MONTHLY",
      memberTargetCount: 2,
      minMemberCount: 2,
      startDate: null,
      visibility: "PRIVATE_INVITE_ONLY",
      rotationMethod: "FIXED_ORDER",
      sharePolicy: null,
      deathPolicy: null,
      governancePolicy: null,
      members: ["amina", "moussa"].map((handle) => ({
        role: handle === "amina" ? "CREATOR" : "MEMBER",
        status: "ACTIVE",
        rotationPosition: null,
        user: { profile: { firstName: handle, mansaIdentifier: handle } },
      })),
    },
    exits: [
      {
        publicReference: "exit",
        status: "PENDING",
        reason: "Sortie",
        requestedAt: "2026-01-01T00:00:00Z",
        resolvedAt: null,
        assessmentSnapshot: {},
        member: { user: { profile: { firstName: "Moussa", mansaIdentifier: "moussa" } } },
      },
    ],
    shares: [],
    decisions: [],
  };
}
function decision(): ClientTontineDecisionRecord {
  return {
    publicReference: "decision",
    type: "MEMBER_REPLACEMENT",
    status: "VOTING",
    expiresAt: "2099-01-01T00:00:00Z",
    createdAt: "2026-01-01T00:00:00Z",
    payload: { candidateHandle: "fatou", exitRequestReference: "exit" },
    quorumRule: { eligibleVoterUserIds: ["amina", "moussa"] },
    votes: [],
    myVote: null,
  };
}
function readiness(): ClientTontineReplacementReadiness {
  return {
    executable: true,
    decisionStatus: "APPROVED",
    requirements: {
      collectiveApprovalRecorded: true,
      collectiveApprovalCurrent: true,
      exitRequestPending: true,
      participationUnchanged: true,
      candidateTermsAccepted: true,
      candidateKycEligible: true,
      unresolvedContributionCount: 2,
      financialSettlementConfirmed: true,
      transferPolicyApproved: true,
      positionEvidenceComplete: true,
      manualReviewRequired: false,
    },
    financialAssessment: {
      confirmedContributionCount: 1,
      verifiedContributionCount: 1,
      confirmedContributionAmount: "10000",
      unresolvedContributionCount: 2,
      unresolvedContributionAmount: "20000",
      overdueContributionAmount: "0",
      futureContributionAmount: "20000",
      contributionsLedgerVerified: true,
      allContributionsConfirmed: false,
    },
    transferAssessment: {
      executable: true,
      manualReviewRequired: false,
      reasons: [],
      contributionIds: ["future1", "future2"],
      rounds: [{ id: "round" }],
    },
  };
}
void test("replacement proposal normalizes review and requires active creator, pending exit and eligible handle", () => {
  const input = {
    exitReference: "exit",
    candidateHandle: " @Fatou ",
    expiresAt: "2099-01-01T00:00:00Z",
  };
  const result = prepareReplacement(context(), "amina", input);
  assert.equal(result.candidateHandle, "fatou");
  assert.equal(input.candidateHandle, " @Fatou ");
  for (const handle of [null, "moussa", "foreign"])
    assert.throws(() => prepareReplacement(context(), handle, input));
  const current = context();
  const exit = current.exits[0];
  assert.ok(exit);
  exit.status = "CANCELLED";
  assert.throws(() => prepareReplacement(current, "amina", input));
  assert.throws(() =>
    prepareReplacement(context(), "amina", { ...input, candidateHandle: "moussa" }),
  );
  assert.throws(() => prepareReplacement(context(), "amina", { ...input, expiresAt: "invalid" }));
  const paused = context();
  paused.detail.status = "SUSPENDED_RISK";
  assert.throws(() => prepareReplacement(paused, "amina", input));
});
void test("replacement vote closes for stale, malformed, nonmember or already-voted state", () => {
  const current = context();
  const record = decision();
  assert.equal(replacementCanVote(current, "moussa", record), true);
  assert.equal(replacementCanVote(current, "foreign", record), false);
  assert.equal(replacementCanVote(current, "amina", { ...record, myVote: "APPROVE" }), false);
  assert.equal(replacementCanVote(current, "amina", { ...record, expiresAt: "2020-01-01" }), false);
  assert.equal(replacementCanVote(current, "amina", { ...record, quorumRule: {} }), false);
  assert.equal(replacementPayload({ ...record, payload: { candidateHandle: 12 } }), null);
});
void test("execution never trusts a positive summary when a prerequisite is false", () => {
  assert.equal(replacementExecutable(readiness()), true);
  for (const key of [
    "collectiveApprovalRecorded",
    "collectiveApprovalCurrent",
    "exitRequestPending",
    "participationUnchanged",
    "candidateTermsAccepted",
    "candidateKycEligible",
    "financialSettlementConfirmed",
    "transferPolicyApproved",
    "positionEvidenceComplete",
  ] as const) {
    const value = readiness();
    value.requirements[key] = false;
    assert.equal(replacementExecutable(value), false, key);
  }
  const manual = readiness();
  manual.requirements.manualReviewRequired = true;
  assert.equal(replacementExecutable(manual), false);
  const ledger = readiness();
  ledger.financialAssessment.contributionsLedgerVerified = false;
  assert.equal(replacementExecutable(ledger), false);
  const blocked = readiness();
  assert.ok(blocked.transferAssessment);
  blocked.transferAssessment.reasons = ["PAST_OR_OPEN_OBLIGATION_UNSETTLED"];
  assert.equal(replacementExecutable(blocked), false);
});
function server() {
  const current = context();
  let controls = readiness();
  let persist = true;
  let posts = 0;
  let executionStatus: "EXECUTED" | "REQUIRES_MANUAL_REVIEW" | "UNKNOWN" | "MFA" = "EXECUTED";
  let disputes: { publicReference: string; subjectReference: string }[] = [];
  const fetcher: typeof fetch = async (url, init) => {
    await Promise.resolve();
    const path = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    assert.equal((init?.headers as Record<string, string>).authorization, "Bearer test");
    let payload: unknown = [];
    if (init?.method === "POST") {
      posts++;
      if (path.endsWith("/replacement-proposals")) {
        if (persist) current.decisions = [decision()];
        payload = { publicReference: "decision" };
      } else if (path.endsWith("/vote")) {
        const choice = (
          JSON.parse(init.body as string) as { choice: "APPROVE" | "REJECT" | "ABSTAIN" }
        ).choice;
        if (persist) {
          const record = current.decisions[0];
          assert.ok(record);
          record.myVote = choice;
        }
        payload = {};
      } else if (path.endsWith("/execute")) {
        assert.deepEqual(JSON.parse(init.body as string), {});
        if (executionStatus === "MFA")
          return new Response(JSON.stringify({ message: "MFA authentication required" }), {
            status: 403,
          });
        if (executionStatus === "REQUIRES_MANUAL_REVIEW") {
          if (persist) disputes = [{ publicReference: "review", subjectReference: "decision" }];
          payload = {
            decisionReference: "decision",
            status: executionStatus,
            reviewReference: "review",
          };
        } else {
          if (persist && executionStatus === "EXECUTED") {
            const record = current.decisions[0];
            assert.ok(record);
            record.status = "EXECUTED";
          }
          payload = {
            decisionReference: "decision",
            status: executionStatus,
            executedAt: "2026-10-10T00:00:00Z",
          };
        }
      }
    } else if (path.endsWith("/readiness")) payload = controls;
    else if (path.endsWith("/disputes")) payload = disputes;
    else if (path.endsWith("/group")) payload = current.detail;
    else if (path.endsWith("/exit-requests")) payload = current.exits;
    else if (path.endsWith("/decisions")) payload = current.decisions;
    else if (path.endsWith("/participation-shares")) payload = current.shares;
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  return {
    current,
    fetcher,
    controls: (value: ClientTontineReplacementReadiness) => {
      controls = value;
    },
    persist: (value: boolean) => {
      persist = value;
    },
    posts: () => posts,
    execution: (status: typeof executionStatus) => {
      executionStatus = status;
    },
  };
}
void test("malformed readiness never reaches rendering or financial execution", () => {
  assert.equal(validTontineReplacementReadiness(readiness()), true);
  for (const value of [
    null,
    {},
    { executable: true },
    { ...readiness(), requirements: {} },
    {
      ...readiness(),
      financialAssessment: { ...readiness().financialAssessment, futureContributionAmount: 20000 },
    },
    { ...readiness(), transferAssessment: undefined },
  ])
    assert.equal(validTontineReplacementReadiness(value), false);
  const empty = readiness();
  assert.ok(empty.transferAssessment);
  empty.transferAssessment.rounds = [];
  assert.equal(replacementExecutable(empty), false);
});
void test("proposal persists, never automatically retries, and refuses an unconfirmed response", async () => {
  const mock = server();
  const proposal = {
    exitReference: "exit",
    candidateHandle: "fatou",
    expiresAt: "2099-01-01T00:00:00Z",
  };
  const result = await submitReplacementProposal(session, "group", "amina", proposal, mock.fetcher);
  assert.equal(result.decisions.length, 1);
  assert.equal(mock.posts(), 1);
  await assert.rejects(
    submitReplacementProposal(session, "group", "amina", proposal, mock.fetcher),
  );
  assert.equal(mock.posts(), 1);
  mock.current.decisions = [];
  mock.persist(false);
  await assert.rejects(
    submitReplacementProposal(session, "group", "amina", proposal, mock.fetcher),
    /non confirmée/,
  );
  assert.equal(mock.posts(), 2);
});
void test("all vote choices require persisted own vote rather than a successful HTTP response", async () => {
  for (const choice of ["APPROVE", "REJECT", "ABSTAIN"] as const) {
    const mock = server();
    mock.current.decisions = [decision()];
    const result = await submitReplacementVote(
      session,
      "group",
      "moussa",
      "decision",
      choice,
      mock.fetcher,
    );
    assert.equal(result.decisions[0]?.myVote, choice);
  }
  const mock = server();
  mock.current.decisions = [decision()];
  mock.persist(false);
  await assert.rejects(
    submitReplacementVote(session, "group", "moussa", "decision", "APPROVE", mock.fetcher),
    /non confirmé/,
  );
});
void test("execution compares fresh controls, sends no chosen financial amounts and confirms persisted decision", async () => {
  const mock = server();
  mock.current.decisions = [{ ...decision(), status: "APPROVED" }];
  await assert.rejects(
    submitReplacementExecution(session, "group", "moussa", "decision", readiness(), mock.fetcher),
  );
  assert.equal(mock.posts(), 0);
  const changed = readiness();
  changed.financialAssessment.futureContributionAmount = "30000";
  mock.controls(changed);
  await assert.rejects(
    submitReplacementExecution(session, "group", "amina", "decision", readiness(), mock.fetcher),
  );
  assert.equal(mock.posts(), 0);
  mock.controls(readiness());
  const result = await submitReplacementExecution(
    session,
    "group",
    "amina",
    "decision",
    readiness(),
    mock.fetcher,
  );
  assert.equal(result.result.status, "EXECUTED");
  assert.equal(mock.posts(), 1);
  mock.current.decisions = [{ ...decision(), status: "APPROVED" }];
  mock.persist(false);
  await assert.rejects(
    submitReplacementExecution(session, "group", "amina", "decision", readiness(), mock.fetcher),
    /non confirmée/,
  );
});
void test("a wrong group cannot become a replacement context", async () => {
  const mock = server();
  mock.current.detail.publicReference = "foreign";
  await assert.rejects(loadTontineReplacement(session, "group", mock.fetcher), /ne correspond pas/);
});
void test("a real MFA refusal is not bypassed or automatically retried", async () => {
  const mock = server();
  mock.current.decisions = [{ ...decision(), status: "APPROVED" }];
  mock.execution("MFA");
  await assert.rejects(
    submitReplacementExecution(session, "group", "amina", "decision", readiness(), mock.fetcher),
    /MFA/,
  );
  assert.equal(mock.posts(), 1);
  assert.equal(mock.current.decisions[0]?.status, "APPROVED");
});
void test("manual review confirms its dossier but never reports an executed replacement", async () => {
  const mock = server();
  mock.current.decisions = [{ ...decision(), status: "APPROVED" }];
  mock.execution("REQUIRES_MANUAL_REVIEW");
  const result = await submitReplacementExecution(
    session,
    "group",
    "amina",
    "decision",
    readiness(),
    mock.fetcher,
  );
  assert.equal(result.result.status, "REQUIRES_MANUAL_REVIEW");
  assert.equal(result.context.decisions[0]?.status, "APPROVED");
  const missing = server();
  missing.current.decisions = [{ ...decision(), status: "APPROVED" }];
  missing.execution("REQUIRES_MANUAL_REVIEW");
  missing.persist(false);
  await assert.rejects(
    submitReplacementExecution(session, "group", "amina", "decision", readiness(), missing.fetcher),
    /non confirmé/,
  );
});
void test("an unknown execution response cannot produce a successful outcome", async () => {
  const mock = server();
  mock.current.decisions = [{ ...decision(), status: "APPROVED" }];
  mock.execution("UNKNOWN");
  await assert.rejects(
    submitReplacementExecution(session, "group", "amina", "decision", readiness(), mock.fetcher),
    /incohérent/,
  );
});
