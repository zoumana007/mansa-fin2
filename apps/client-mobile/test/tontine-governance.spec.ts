import assert from "node:assert/strict";
import { test } from "node:test";
import type { ClientTontineDecisionRecord } from "../src/api/tontines";
import { voteClientTontineRefundConsent } from "../src/api/tontines";
import {
  loadTontineGovernance,
  prepareTontineGovernance,
  submitTontineGovernance,
  submitTontineGovernanceVote,
  tontineDueDateCandidates,
  tontineGovernanceCanVote,
  tontineLifecycleActions,
  tontineRefundConsentPayload,
  previewTontineRefundConsent,
  proposeTontineRefundConsent,
  type TontineGovernanceContext,
  type TontineGovernanceProposal,
} from "../src/services/tontine-governance";

const now = Date.parse("2026-11-01T00:00:00Z");
const session = {
  apiBaseUrl: "https://api.example.test",
  accessToken: "test-token",
  payerWalletId: "wallet",
};
function context(): TontineGovernanceContext {
  return {
    detail: {
      publicReference: "tnt_test",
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
      startDate: "2026-01-01T00:00:00Z",
      visibility: "PRIVATE_INVITE_ONLY",
      rotationMethod: "FIXED_ORDER",
      sharePolicy: null,
      deathPolicy: null,
      governancePolicy: null,
      members: ["amina", "fatou"].map((handle) => ({
        role: handle === "amina" ? "CREATOR" : "MEMBER",
        status: "ACTIVE",
        rotationPosition: null,
        user: { profile: { firstName: handle, mansaIdentifier: handle } },
      })),
    },
    rounds: [1, 2, 3].map((number) => ({
      roundNumber: number,
      opensAt: `2099-0${String(number)}-01T00:00:00Z`,
      dueAt: `2099-0${String(number)}-10T00:00:00Z`,
      graceEndsAt: null,
      expectedGrossAmount: "20000",
      confirmedGrossAmount: "0",
      payoutStatus: "NOT_READY",
      beneficiaryMember: null,
      beneficiaryParticipationShare: null,
      dueDateChangeEligible: true,
    })),
    decisions: [],
  };
}
function decision(type = "LIFECYCLE_PAUSE"): ClientTontineDecisionRecord {
  return {
    publicReference: "tnd_vote",
    type,
    status: "VOTING",
    expiresAt: "2100-01-01T00:00:00Z",
    createdAt: "2026-01-01T00:00:00Z",
    payload:
      type === "ROUND_DUE_DATE_CHANGE"
        ? {
            roundNumber: 2,
            previousDueAt: "2099-02-10T00:00:00Z",
            newDueAt: "2099-02-12T00:00:00Z",
          }
        : { action: "PAUSE", targetStatus: "PAUSED" },
    quorumRule: { eligibleVoterUserIds: ["amina", "fatou"] },
    votes: [],
    myVote: null,
  };
}
const pause: TontineGovernanceProposal = {
  kind: "LIFECYCLE",
  input: { action: "PAUSE", expiresAt: "2100-01-01T00:00:00Z" },
};

void test("round replan vote uses displayed immutable plan and verifies persisted own vote", async () => {
  const current = context();
  const plan = {
    ...decision("REFUND_ROUND_REPLAN"),
    payload: {
      version: 1,
      roundNumber: 1,
      countryCode: "ML",
      environment: "SANDBOX",
      currencyCode: "XOF",
      originalGross: "20000",
      remainingGross: "15000",
      refundedPrincipal: "5000",
      previousDueAt: "2026-01-01T00:00:00Z",
      evidenceHash: "a".repeat(64),
      snapshotHash: "b".repeat(64),
      mode: "REDUCED_PAYOUT",
      newDueAt: null,
      reason: "Montant réduit consenti",
    },
  };
  current.decisions = [plan];
  let posts = 0;
  const client: typeof fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (init?.method === "POST") {
      posts += 1;
      assert.match(url, /refund-replans\/tnd_vote\/votes$/);
      assert.deepEqual(JSON.parse(typeof init.body === "string" ? init.body : "{}"), {
        countryCode: "ML",
        environment: "SANDBOX",
        choice: "APPROVE",
        expectedSnapshotHash: plan.payload.snapshotHash,
      });
      plan.myVote = "APPROVE";
      return Promise.resolve(
        Response.json({
          publicReference: plan.publicReference,
          status: "VOTING",
          payload: plan.payload,
          executionAvailable: false,
          requiresNewPayoutReviews: true,
        }),
      );
    }
    return Promise.resolve(
      Response.json(
        url.endsWith("/decisions")
          ? current.decisions
          : url.endsWith("/rounds")
            ? current.rounds
            : current.detail,
      ),
    );
  };
  await assert.rejects(
    submitTontineGovernanceVote(
      session,
      "tnt_test",
      "amina",
      plan.publicReference,
      "APPROVE",
      client,
      "c".repeat(64),
    ),
  );
  assert.equal(posts, 0);
  const result = await submitTontineGovernanceVote(
    session,
    "tnt_test",
    "amina",
    plan.publicReference,
    "APPROVE",
    client,
    plan.payload.snapshotHash,
  );
  assert.equal(posts, 1);
  assert.equal(result.decisions[0]?.myVote, "APPROVE");
});
function refundDecision() {
  return {
    ...decision("REFUND_FUND_RELEASE"),
    payload: {
      version: 1,
      refundReference: `tnrf_${"a".repeat(32)}`,
      contributionReference: "tnc_test",
      snapshotHash: "a".repeat(64),
      amount: "6000",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "SANDBOX",
      sourceRoundNumber: 1,
      reason: "Remboursement du principal",
    },
  };
}
void test("persisted replan vote survives rapid execution but rejects substituted plan or missing vote", async () => {
  for (const scenario of [
    "DEFER",
    "REDUCED_PAYOUT",
    "CHANGED_HASH",
    "MISSING_VOTE",
    "EXPIRED",
  ] as const) {
    const current = context();
    const payload = {
      version: 1,
      roundNumber: 1,
      countryCode: "ML",
      environment: "SANDBOX",
      currencyCode: "XOF",
      originalGross: "20000",
      remainingGross: "15000",
      refundedPrincipal: "5000",
      previousDueAt: "2026-01-01T00:00:00Z",
      evidenceHash: "a".repeat(64),
      snapshotHash: "b".repeat(64),
      mode: scenario === "REDUCED_PAYOUT" ? "REDUCED_PAYOUT" : "DEFER",
      newDueAt: scenario === "REDUCED_PAYOUT" ? null : "2099-01-10T00:00:00Z",
      reason: "Plan collectif après remboursement",
    };
    const original = { ...decision("REFUND_ROUND_REPLAN"), payload };
    current.decisions = [original];
    let posts = 0;
    const client: typeof fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (init?.method === "POST") {
        posts++;
        current.decisions = [
          {
            ...original,
            status: scenario === "EXPIRED" ? "EXPIRED" : "EXECUTED",
            myVote: scenario === "MISSING_VOTE" ? null : "APPROVE",
            payload:
              scenario === "CHANGED_HASH" ? { ...payload, snapshotHash: "c".repeat(64) } : payload,
          },
        ];
        if (scenario === "DEFER") {
          const round = current.rounds[0];
          assert.ok(round);
          current.rounds[0] = {
            ...round,
            dueAt: payload.newDueAt ?? round.dueAt,
            payoutStatus: "BLOCKED",
          };
        }
        return Promise.resolve(
          Response.json({
            publicReference: original.publicReference,
            status: "APPROVED",
            payload,
            executionAvailable: false,
            requiresNewPayoutReviews: true,
          }),
        );
      }
      return Promise.resolve(
        Response.json(
          url.endsWith("/decisions")
            ? current.decisions
            : url.endsWith("/rounds")
              ? current.rounds
              : current.detail,
        ),
      );
    };
    const run = () =>
      submitTontineGovernanceVote(
        session,
        "tnt_test",
        "amina",
        original.publicReference,
        "APPROVE",
        client,
        payload.snapshotHash,
      );
    if (scenario === "DEFER" || scenario === "REDUCED_PAYOUT") {
      const result = await run();
      assert.equal(result.decisions[0]?.status, "EXECUTED");
      assert.equal(result.decisions[0].myVote, "APPROVE");
      if (scenario === "DEFER") {
        assert.equal(result.rounds[0]?.dueAt, payload.newDueAt);
        assert.equal(result.rounds[0].payoutStatus, "BLOCKED");
      }
    } else await assert.rejects(run(), /vote n’est pas confirmé/);
    assert.equal(posts, 1);
  }
});
void test("refund proposal freezes preview, submits no amount and reconciles persisted decision", async () => {
  const current = context();
  const refund = refundDecision();
  let posts = 0;
  const base = fetcher(current, []);
  const client: typeof fetch = (url, init) => {
    assert.ok(typeof url === "string");
    if (url.endsWith("/consent-preview"))
      return Promise.resolve(
        new Response(
          JSON.stringify({
            payload: refund.payload,
            executionAvailable: false,
            fundsReleased: false,
          }),
        ),
      );
    if (init?.method === "POST") {
      posts++;
      assert.ok(url.endsWith("/consent"));
      assert.deepEqual(JSON.parse(typeof init.body === "string" ? init.body : "{}"), {
        countryCode: "ML",
        environment: "SANDBOX",
        expiresAt: refund.expiresAt,
      });
      current.decisions = [refund];
      return Promise.resolve(
        new Response(
          JSON.stringify({
            publicReference: refund.publicReference,
            executionAvailable: false,
            fundsReleased: false,
          }),
        ),
      );
    }
    return base(url, init);
  };
  const preview = await previewTontineRefundConsent(
    session,
    "tnt_test",
    refund.payload.refundReference,
    client,
  );
  await assert.rejects(
    proposeTontineRefundConsent(
      session,
      "tnt_test",
      { ...preview, amount: "7000" },
      refund.expiresAt,
      client,
    ),
    /changé/,
  );
  assert.equal(posts, 0);
  assert.equal(
    (await proposeTontineRefundConsent(session, "tnt_test", preview, refund.expiresAt, client))
      .decisions[0]?.publicReference,
    refund.publicReference,
  );
  assert.equal(posts, 1);
});
void test("refund API refuses substituted decisions, execution claims and malformed statuses", async () => {
  for (const change of [
    { publicReference: "tnd_other" },
    { executionAvailable: true },
    { fundsReleased: true },
    { status: "EXECUTED" },
    { status: null },
  ]) {
    await assert.rejects(
      voteClientTontineRefundConsent(
        session,
        "tnt_test",
        "tnd_vote",
        { countryCode: "ML", environment: "SANDBOX", choice: "REJECT" },
        () =>
          Promise.resolve(
            new Response(
              JSON.stringify({
                publicReference: "tnd_vote",
                status: "REJECTED",
                executionAvailable: false,
                fundsReleased: false,
                ...change,
              }),
            ),
          ),
      ),
      /vérifié/,
    );
  }
});
void test("refund consent validates exact money, origin, context and frozen evidence", () => {
  const current = context();
  const valid = refundDecision();
  assert.ok(tontineRefundConsentPayload(valid));
  assert.equal(tontineGovernanceCanVote(current, "fatou", valid, now), true);
  for (const change of [
    { amount: "-1" },
    { amount: "1.5" },
    { sourceRoundNumber: 0 },
    { snapshotHash: "invalid" },
    { environment: "" },
    { reason: "" },
  ]) {
    const invalid = { ...valid, payload: { ...valid.payload, ...change } };
    assert.equal(tontineRefundConsentPayload(invalid), null);
    assert.equal(tontineGovernanceCanVote(current, "fatou", invalid, now), false);
  }
  assert.equal(
    tontineGovernanceCanVote(
      current,
      "fatou",
      { ...valid, payload: { ...valid.payload, countryCode: "FR" } },
      now,
    ),
    false,
  );
});
void test("refund votes use the dedicated endpoint and persisted own vote; no amount is submitted", async () => {
  const current = context();
  const refund = refundDecision();
  current.decisions = [refund];
  let posts = 0;
  const base = fetcher(current, []);
  const client: typeof fetch = (url, init) => {
    if (init?.method !== "POST") return base(url, init);
    posts++;
    assert.ok(typeof url === "string");
    assert.ok(url.endsWith("/refund-consents/tnd_vote/votes"));
    const input: unknown = JSON.parse(typeof init.body === "string" ? init.body : "{}");
    assert.deepEqual(input, { countryCode: "ML", environment: "SANDBOX", choice: "APPROVE" });
    refund.myVote = "APPROVE";
    refund.status = "APPROVED";
    return Promise.resolve(
      new Response(
        JSON.stringify({
          publicReference: "tnd_vote",
          status: "APPROVED",
          executionAvailable: false,
          fundsReleased: false,
        }),
      ),
    );
  };
  await assert.rejects(
    submitTontineGovernanceVote(
      session,
      "tnt_test",
      "fatou",
      "tnd_vote",
      "APPROVE",
      client,
      "b".repeat(64),
    ),
    /changé/,
  );
  assert.equal(posts, 0);
  const updated = await submitTontineGovernanceVote(
    session,
    "tnt_test",
    "fatou",
    "tnd_vote",
    "APPROVE",
    client,
    refund.payload.snapshotHash,
  );
  assert.equal(posts, 1);
  assert.equal(updated.decisions[0]?.status, "APPROVED");
});
const due: TontineGovernanceProposal = {
  kind: "DUE_DATE",
  input: { roundNumber: 2, newDueAt: "2099-02-12T00:00:00Z", expiresAt: "2100-01-01T00:00:00Z" },
};
void test("lifecycle actions preserve cancellation as a pending workflow, not deletion", () => {
  assert.deepEqual(tontineLifecycleActions("ACTIVE"), ["PAUSE", "CANCEL"]);
  assert.deepEqual(tontineLifecycleActions("PAUSED"), ["RESUME", "CANCEL"]);
  for (const status of ["DRAFT", "DISPUTED", "SUSPENDED_RISK", "COMPLETED", "CANCEL_PENDING"])
    assert.deepEqual(tontineLifecycleActions(status), []);
});
void test("only the active creator prepares proposals and the review is immutable", () => {
  const current = context();
  const reviewed = prepareTontineGovernance(current, "amina", pause, now);
  assert.notEqual(reviewed.input, pause.input);
  for (const handle of [null, "fatou", "outsider"])
    assert.throws(() => prepareTontineGovernance(current, handle, pause, now), /créateur/);
  const member = current.detail.members[0];
  assert.ok(member);
  member.status = "SUSPENDED";
  assert.throws(() => prepareTontineGovernance(current, "amina", pause, now));
});
void test("stale stage, live duplicate and invalid expiry cannot reach submission", () => {
  const current = context();
  current.detail.status = "PAUSED";
  assert.throws(() => prepareTontineGovernance(current, "amina", pause, now), /état/);
  current.detail.status = "ACTIVE";
  current.decisions = [decision()];
  assert.throws(() => prepareTontineGovernance(current, "amina", pause, now), /équivalente/);
  const open = current.decisions[0];
  assert.ok(open);
  open.expiresAt = "2026-01-01T00:00:00Z";
  assert.doesNotThrow(() => prepareTontineGovernance(current, "amina", pause, now));
  for (const expiresAt of ["invalid", "2020-01-01T00:00:00Z"])
    assert.throws(
      () =>
        prepareTontineGovernance(
          current,
          "amina",
          { kind: "LIFECYCLE", input: { action: "PAUSE", expiresAt } },
          now,
        ),
      /future/,
    );
});
void test("dates preserve chronology, opening and untouched obligations", () => {
  const current = context();
  assert.doesNotThrow(() => prepareTontineGovernance(current, "amina", due, now));
  for (const newDueAt of [
    "invalid",
    "2099-02-01T00:00:00Z",
    "2099-01-05T00:00:00Z",
    "2099-03-10T00:00:00Z",
  ])
    assert.throws(() =>
      prepareTontineGovernance(
        current,
        "amina",
        { kind: "DUE_DATE", input: { ...due.input, roundNumber: 2, newDueAt } },
        now,
      ),
    );
  const round = current.rounds[1];
  assert.ok(round);
  round.dueDateChangeEligible = false;
  assert.equal(tontineDueDateCandidates(current, now).length, 2);
  assert.throws(() => prepareTontineGovernance(current, "amina", due, now), /futur/);
});
void test("voting requires an active membership, valid payload and current date snapshot", () => {
  const current = context();
  const record = decision();
  assert.equal(tontineGovernanceCanVote(current, "fatou", record, now), true);
  assert.equal(tontineGovernanceCanVote(current, "outsider", record, now), false);
  record.payload = { action: "CANCEL", targetStatus: "CANCEL_PENDING" };
  assert.equal(tontineGovernanceCanVote(current, "fatou", record, now), false);
  const date = decision("ROUND_DUE_DATE_CHANGE");
  assert.equal(tontineGovernanceCanVote(current, "fatou", date, now), true);
  const round = current.rounds[1];
  assert.ok(round);
  round.dueAt = "2099-02-11T00:00:00Z";
  assert.equal(tontineGovernanceCanVote(current, "fatou", date, now), false);
  date.quorumRule = { eligibleVoterUserIds: ["amina", "amina"] };
  assert.equal(tontineGovernanceCanVote(current, "amina", date, now), false);
});
function fetcher(current: TontineGovernanceContext, posts: string[], confirm = true): typeof fetch {
  return (url, init) => {
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test-token");
    const path = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    if (init?.method === "POST") {
      posts.push(path);
      const body = JSON.parse(typeof init.body === "string" ? init.body : "{}") as {
        action?: string;
        choice?: "APPROVE" | "REJECT" | "ABSTAIN";
      };
      if (path.endsWith("/vote")) {
        const vote = current.decisions[0];
        assert.ok(vote);
        if (confirm) vote.myVote = body.choice ?? null;
      } else if (confirm)
        current.decisions.push(
          decision(
            path.endsWith("/round-due-date-proposals")
              ? "ROUND_DUE_DATE_CHANGE"
              : "LIFECYCLE_PAUSE",
          ),
        );
      return Promise.resolve(
        new Response(
          JSON.stringify({
            publicReference: "tnd_vote",
            type: "LIFECYCLE_PAUSE",
            status: "VOTING",
          }),
        ),
      );
    }
    return Promise.resolve(
      new Response(
        JSON.stringify(
          path.endsWith("/decisions")
            ? current.decisions
            : path.endsWith("/rounds")
              ? current.rounds
              : current.detail,
        ),
      ),
    );
  };
}
void test("load authenticates three resources, scopes the group and excludes unrelated decisions", async () => {
  const current = context();
  current.decisions = [decision(), { ...decision(), type: "MEMBER_REPLACEMENT" }];
  const seen: string[] = [];
  const base = fetcher(current, []);
  const loaded = await loadTontineGovernance(session, "tnt_test", (url, init) => {
    seen.push(typeof url === "string" ? url : url instanceof URL ? url.href : url.url);
    return base(url, init);
  });
  assert.equal(seen.length, 3);
  assert.equal(loaded.decisions.length, 1);
  current.detail.publicReference = "other";
  await assert.rejects(loadTontineGovernance(session, "tnt_test", base), /correspond/);
});
void test("proposal revalidates fresh state and requires persisted confirmation", async () => {
  const current = context();
  const posts: string[] = [];
  const updated = await submitTontineGovernance(
    session,
    "tnt_test",
    "amina",
    pause,
    fetcher(current, posts),
  );
  assert.equal(posts.length, 1);
  assert.equal(updated.decisions[0]?.publicReference, "tnd_vote");
  const paused = context();
  paused.detail.status = "PAUSED";
  const rejected: string[] = [];
  await assert.rejects(
    submitTontineGovernance(session, "tnt_test", "amina", pause, fetcher(paused, rejected)),
  );
  assert.equal(rejected.length, 0);
  await assert.rejects(
    submitTontineGovernance(session, "tnt_test", "amina", pause, fetcher(context(), [], false)),
    /confirmée/,
  );
});
void test("all three vote choices are confirmed from the authenticated persisted own vote", async () => {
  for (const choice of ["APPROVE", "REJECT", "ABSTAIN"] as const) {
    const current = context();
    current.decisions = [decision()];
    const posts: string[] = [];
    const updated = await submitTontineGovernanceVote(
      session,
      "tnt_test",
      "fatou",
      "tnd_vote",
      choice,
      fetcher(current, posts),
    );
    assert.equal(updated.decisions[0]?.myVote, choice);
    assert.equal(posts.length, 1);
  }
  const current = context();
  current.decisions = [decision()];
  await assert.rejects(
    submitTontineGovernanceVote(
      session,
      "tnt_test",
      "fatou",
      "tnd_vote",
      "APPROVE",
      fetcher(current, [], false),
    ),
    /confirmé/,
  );
});
void test("date proposal uses its dedicated endpoint and sends no financial amounts", async () => {
  const current = context();
  const posts: string[] = [];
  const base = fetcher(current, posts);
  const updated = await submitTontineGovernance(session, "tnt_test", "amina", due, (url, init) => {
    if (init?.method === "POST") {
      const input: unknown = JSON.parse(typeof init.body === "string" ? init.body : "{}");
      assert.deepEqual(input, due.input);
    }
    return base(url, init);
  });
  assert.ok(posts[0]?.endsWith("/round-due-date-proposals"));
  assert.equal(updated.decisions[0]?.type, "ROUND_DUE_DATE_CHANGE");
});
void test("a failed calendar resource never becomes a fabricated governance context", async () => {
  const base = fetcher(context(), []);
  await assert.rejects(
    loadTontineGovernance(session, "tnt_test", (url, init) => {
      const path = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
      return path.endsWith("/rounds") ? Promise.reject(new Error("offline")) : base(url, init);
    }),
    /offline/,
  );
});
