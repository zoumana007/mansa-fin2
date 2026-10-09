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
