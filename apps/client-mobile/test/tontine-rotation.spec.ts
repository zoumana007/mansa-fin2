import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  ClientTontineDecisionRecord,
  ClientTontineDetail,
  ClientTontineParticipationShare,
} from "../src/api/tontines";
import {
  loadTontineRotation,
  moveTontineShare,
  prepareTontineRotation,
  tontineDecisionShareOrder,
  tontineRotationVotingOpen,
  tontineVoteProgress,
  validateTontineShareOrder,
  prepareTontineShareSwap,
  tontineSwapCandidates,
  tontineSwapPartsEligible,
  type TontineRotationContext,
} from "../src/services/tontine-rotation";

const now = Date.parse("2026-11-01T00:00:00Z");
const shares: ClientTontineParticipationShare[] = [1, 2, 3].map((shareNumber) => ({
  publicReference: `tns_${String(shareNumber)}`,
  shareNumber,
  payoutMode: "INDIVIDUAL",
  status: "ACTIVE",
  holders: [],
}));
const detail: ClientTontineDetail = {
  publicReference: "tnt_test",
  name: "Test",
  description: null,
  type: "ROTATING",
  status: "DRAFT",
  countryCode: "ML",
  currencyCode: "XOF",
  contributionAmount: "10000",
  frequency: "MONTHLY",
  memberTargetCount: 2,
  minMemberCount: 2,
  startDate: null,
  visibility: "PRIVATE",
  rotationMethod: "MEMBER_VOTE_BEFORE_START",
  sharePolicy: null,
  deathPolicy: null,
  governancePolicy: null,
  members: ["amina", "fatou"].map((handle) => ({
    role: "MEMBER",
    status: "ACTIVE",
    rotationPosition: null,
    user: { profile: { firstName: null, mansaIdentifier: handle } },
  })),
};
const decision: ClientTontineDecisionRecord = {
  publicReference: "tnd_test",
  type: "INITIAL_SHARE_ROTATION",
  status: "VOTING",
  expiresAt: "2026-12-01T00:00:00Z",
  createdAt: "2026-11-01T00:00:00Z",
  payload: { shareReferences: ["tns_3", "tns_1", "tns_2"] },
  quorumRule: { eligibleVoterUserIds: ["amina", "fatou"] },
  votes: [],
  myVote: null,
};
const order = ["tns_3", "tns_1", "tns_2"];

void test("every active part appears once, regardless of member count", () => {
  assert.equal(validateTontineShareOrder(shares, order), true);
  assert.deepEqual(tontineDecisionShareOrder(decision, shares), order);
  for (const invalid of [
    [],
    ["tns_1", "tns_2"],
    ["tns_1", "tns_1", "tns_2"],
    ["tns_1", "tns_2", "tns_external"],
  ])
    assert.equal(validateTontineShareOrder(shares, invalid), false);
  assert.equal(
    validateTontineShareOrder(
      shares.map((share) => ({ ...share, status: "PENDING_ACCEPTANCE" })),
      order,
    ),
    false,
  );
});
void test("moving a part preserves the complete set without mutating it", () => {
  assert.deepEqual(moveTontineShare(order, "tns_1", -1), ["tns_1", "tns_3", "tns_2"]);
  assert.deepEqual(moveTontineShare(order, "tns_1", 1), ["tns_3", "tns_2", "tns_1"]);
  assert.deepEqual(order, ["tns_3", "tns_1", "tns_2"]);
  assert.equal(moveTontineShare(order, "tns_3", -1), order);
  assert.equal(moveTontineShare(order, "unknown", 1), order);
});
void test("proposal includes the order and expiration but no client-selected quorum", () => {
  const result = prepareTontineRotation(
    { detail, shares, decisions: [] },
    order,
    new Date(decision.expiresAt),
    now,
  );
  assert.deepEqual(result, {
    shareReferences: order,
    expiresAt: new Date(decision.expiresAt).toISOString(),
  });
});
void test("frozen state, pending parts, invalid expiry and open proposals block submission", () => {
  const context = { detail, shares, decisions: [] };
  for (const changed of [
    { ...context, detail: { ...detail, status: "ACTIVE" } },
    { ...context, detail: { ...detail, rotationMethod: "FIXED_ORDER" } },
    { ...context, detail: { ...detail, members: [] } },
    { ...context, decisions: [decision] },
    {
      ...context,
      shares: [
        ...shares,
        {
          ...shares[0],
          publicReference: "tns_4",
          shareNumber: 4,
          payoutMode: "INDIVIDUAL" as const,
          status: "ACTIVE",
          holders: [],
        },
      ],
    },
  ])
    assert.throws(() => prepareTontineRotation(changed, order, new Date(decision.expiresAt), now));
  for (const expiration of [new Date(now), new Date(NaN), new Date(0)])
    assert.throws(() => prepareTontineRotation(context, order, expiration, now));
  assert.doesNotThrow(() =>
    prepareTontineRotation(
      { ...context, decisions: [{ ...decision, expiresAt: "2026-10-01" }] },
      order,
      new Date(decision.expiresAt),
      now,
    ),
  );
});
void test("malformed, duplicated or changed decision payloads cannot be voted on", () => {
  for (const payload of [
    null,
    {},
    { shareReferences: "tns_1" },
    { shareReferences: [1, 2, 3] },
    { shareReferences: ["tns_1", "tns_1", "tns_2"] },
  ])
    assert.equal(tontineDecisionShareOrder({ ...decision, payload }, shares), null);
  assert.equal(tontineDecisionShareOrder(decision, shares.slice(1)), null);
});
void test("only unexpired initial part votes are open", () => {
  assert.equal(tontineRotationVotingOpen(decision, now), true);
  for (const changed of [
    { ...decision, status: "EXECUTED" },
    { ...decision, type: "PAUSE" },
    { ...decision, expiresAt: "invalid" },
    { ...decision, expiresAt: new Date(now).toISOString() },
  ])
    assert.equal(tontineRotationVotingOpen(changed, now), false);
});
void test("progress counts voters rather than parts and excludes outsiders", () => {
  const votes = [
    { voterUserId: "amina", choice: "APPROVE", createdAt: "" },
    { voterUserId: "fatou", choice: "ABSTAIN", createdAt: "" },
    { voterUserId: "outsider", choice: "APPROVE", createdAt: "" },
  ];
  assert.deepEqual(tontineVoteProgress({ ...decision, votes }), {
    approvals: 1,
    received: 2,
    required: 2,
  });
  assert.equal(
    tontineVoteProgress({ ...decision, quorumRule: { eligibleVoterUserIds: ["amina", "amina"] } }),
    null,
  );
  assert.equal(tontineVoteProgress({ ...decision, quorumRule: null }), null);
});

void test("rotation loads its three authenticated resources without fabricating missing data", async () => {
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "test-token",
    payerWalletId: "wallet",
  };
  const paths: string[] = [];
  const fetcher: typeof fetch = (url, init) => {
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test-token");
    const path = typeof url === "string" ? url : "";
    paths.push(path);
    const body = path.endsWith("/decisions")
      ? [decision, { ...decision, type: "PAUSE" }]
      : path.endsWith("/participation-shares")
        ? shares
        : detail;
    return Promise.resolve(new Response(JSON.stringify(body)));
  };
  const context = await loadTontineRotation(session, "tnt_test", fetcher);
  assert.equal(paths.length, 3);
  assert.equal(context.decisions.length, 1);
  assert.deepEqual(context.shares, shares);
  await assert.rejects(
    loadTontineRotation(session, "tnt_test", () =>
      Promise.resolve(new Response("{}", { status: 503 })),
    ),
  );
  await assert.rejects(loadTontineRotation(session, "other", fetcher), /reference mismatch/);
});

function swapContext(): TontineRotationContext {
  return {
    detail: { ...detail, status: "ACTIVE" },
    shares,
    decisions: [],
    rounds: shares.map((share) => ({
      roundNumber: share.shareNumber,
      opensAt: "2027-01-01T00:00:00Z",
      dueAt: "2027-01-02T00:00:00Z",
      graceEndsAt: null,
      expectedGrossAmount: "30000",
      confirmedGrossAmount: "0",
      payoutStatus: "NOT_READY",
      swapEligible: true,
      beneficiaryMember: null,
      beneficiaryParticipationShare: {
        publicReference: share.publicReference,
        payoutMode: share.payoutMode,
        holders: [],
      },
    })),
  };
}
void test("a swap selects exactly two future intact parts, not the entire calendar", () => {
  const context = swapContext();
  const result = prepareTontineShareSwap(
    context,
    ["tns_3", "tns_1"],
    new Date(decision.expiresAt),
    now,
  );
  assert.deepEqual(result.shareReferences, ["tns_3", "tns_1"]);
  for (const refs of [[], ["tns_1"], ["tns_1", "tns_1"], ["tns_1", "tns_unknown"], order])
    assert.equal(tontineSwapPartsEligible(context, refs, now), false);
});
void test("missing server eligibility, opened or paid rounds cannot be selected", () => {
  for (const kind of ["missing", "started", "paid", "inactive"]) {
    const context = swapContext();
    const round = context.rounds?.[0];
    assert.ok(round);
    if (kind === "missing") delete round.swapEligible;
    if (kind === "started") round.opensAt = new Date(now).toISOString();
    if (kind === "paid") round.payoutStatus = "PAID";
    if (kind === "inactive")
      context.shares = context.shares.map((share) =>
        share.publicReference === "tns_1" ? { ...share, status: "CANCELLED" } : share,
      );
    assert.equal(tontineSwapPartsEligible(context, ["tns_1", "tns_2"], now), false);
    assert.equal(tontineSwapCandidates(context, now).length, 2);
  }
});
void test("a swap requires ongoing state, active voters and no other live swap", () => {
  const context = swapContext();
  const swapDecision = { ...decision, type: "SHARE_ROTATION_SWAP" };
  for (const changed of [
    { ...context, detail: { ...context.detail, status: "DRAFT" } },
    { ...context, detail: { ...context.detail, members: [] } },
    { ...context, decisions: [swapDecision] },
  ])
    assert.throws(() =>
      prepareTontineShareSwap(changed, ["tns_1", "tns_2"], new Date(decision.expiresAt), now),
    );
  assert.doesNotThrow(() =>
    prepareTontineShareSwap(
      { ...context, detail: { ...context.detail, status: "PAUSED" } },
      ["tns_1", "tns_2"],
      new Date(decision.expiresAt),
      now,
    ),
  );
});
void test("swap decision parses only two distinct current parts", () => {
  const swapDecision = {
    ...decision,
    type: "SHARE_ROTATION_SWAP",
    payload: { shareReferences: ["tns_1", "tns_2"] },
  };
  assert.deepEqual(tontineDecisionShareOrder(swapDecision, shares), ["tns_1", "tns_2"]);
  assert.equal(tontineRotationVotingOpen(swapDecision, now, "SHARE_ROTATION_SWAP"), true);
  assert.equal(tontineRotationVotingOpen(swapDecision, now), false);
  assert.equal(
    tontineDecisionShareOrder({ ...swapDecision, payload: { shareReferences: order } }, shares),
    null,
  );
});
void test("swap loads authenticated round eligibility in parallel with group data", async () => {
  const context = swapContext();
  const paths: string[] = [];
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "test-token",
    payerWalletId: "wallet",
  };
  const fetcher: typeof fetch = (url, init) => {
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test-token");
    const path = typeof url === "string" ? url : "";
    paths.push(path);
    const body = path.endsWith("/rounds")
      ? context.rounds
      : path.endsWith("/decisions")
        ? [{ ...decision, type: "SHARE_ROTATION_SWAP" }, decision]
        : path.endsWith("/participation-shares")
          ? shares
          : context.detail;
    return Promise.resolve(new Response(JSON.stringify(body)));
  };
  const result = await loadTontineRotation(session, "tnt_test", fetcher, "SHARE_ROTATION_SWAP");
  assert.equal(paths.length, 4);
  assert.equal(result.decisions.length, 1);
  assert.equal(result.decisions[0]?.type, "SHARE_ROTATION_SWAP");
  assert.equal(tontineSwapCandidates(result, now).length, 3);
});
void test("swap review trims its reason and rejects empty or oversized reasons", () => {
  const context = swapContext();
  const references = context.shares.slice(0, 2).map((share) => share.publicReference);
  const expiration = new Date("2027-01-01T00:00:00Z");
  const now = new Date("2026-01-01T00:00:00Z").getTime();
  assert.equal(
    prepareTontineShareSwap(context, references, expiration, now, "  Accord commun  ").reason,
    "Accord commun",
  );
  for (const reason of ["", " ", "ab", "x".repeat(1001)]) {
    assert.throws(
      () => prepareTontineShareSwap(context, references, expiration, now, reason),
      /motif/,
    );
  }
});
