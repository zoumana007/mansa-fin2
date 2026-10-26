import assert from "node:assert/strict";
import test from "node:test";
import type { ControlSession } from "../src/auth/control-session";
import {
  canReconcileSavings,
  readSavingsDiagnosis,
  readSavingsReview,
  readSavingsResolution,
  proposeSavingsReview,
  decideSavingsReview,
  repairSavingsReview,
  parseSavingsDiagnosis,
  parseSavingsReview,
  parseSavingsResolution,
} from "../src/savings/savings-reconciliation-client";
import { visibleAdminSections } from "../src/auth/access-policy";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SavingsReconciliationWorkspace } from "../src/components/SavingsReconciliationWorkspace";

const op = "00000000-0000-4000-8000-000000000001",
  reviewId = "00000000-0000-4000-8000-000000000002";
const maker = "00000000-0000-4000-8000-000000000003",
  checker = "00000000-0000-4000-8000-000000000004";
const now = "2026-10-26T12:00:00.000Z";
const diagnosis = {
  kind: "WITHDRAWAL",
  id: op,
  vaultId: maker,
  status: "PENDING",
  amount: "9007199254740993",
  currencyCode: "XOF",
  proof: "CONFIRMED",
  ledgerLinked: false,
  requiresReview: true,
  canRepairAutomatically: false,
};
const review = {
  id: reviewId,
  withdrawalRequestId: op,
  ruleRunId: null,
  diagnosis,
  status: "OPEN",
  proposedByUserId: maker,
  proposedAt: now,
  proposalReason: "Motif audité",
  reviewedByUserId: null,
  reviewedAt: null,
  reviewReason: null,
};
const receipt = {
  id: maker,
  reviewId,
  ledgerTransactionId: checker,
  executedByUserId: checker,
  executedAt: now,
  reason: "Motif audité",
  outcome: {
    ...diagnosis,
    status: "EXECUTED",
    ledgerLinked: true,
    requiresReview: false,
    moneyMoved: false,
    metadataRepaired: true,
  },
};
const session: ControlSession = {
  apiBaseUrl: "https://api.test/",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set([
      "ledger.audit.read",
      "savings.reconciliation.propose",
      "savings.reconciliation.decide",
      "savings.reconciliation.execute",
    ]),
  },
};
function seam(value: unknown, status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(
      new Response(JSON.stringify(value), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;
  return { calls, fetcher };
}

void test("savings access requires authentication, MFA, audit and the exact action permission", async () => {
  assert.ok(visibleAdminSections(session.access).includes("Réconciliation épargne"));
  for (const access of [
    { ...session.access, authenticated: false },
    { ...session.access, mfaVerified: false },
    { ...session.access, permissions: new Set<string>() },
  ]) {
    const restricted = { ...session, access },
      f = seam(diagnosis);
    assert.equal(canReconcileSavings(restricted), false);
    await assert.rejects(readSavingsDiagnosis(restricted, "WITHDRAWAL", op, f.fetcher));
    assert.equal(f.calls.length, 0);
  }
  const reader = {
      ...session,
      access: { ...session.access, permissions: new Set(["ledger.audit.read"]) },
    },
    f = seam(review);
  assert.equal(canReconcileSavings(reader, "decide"), false);
  await assert.rejects(proposeSavingsReview(reader, "WITHDRAWAL", op, "Motif audité", f.fetcher));
  await assert.rejects(decideSavingsReview(reader, reviewId, true, "Motif audité", f.fetcher));
  await assert.rejects(repairSavingsReview(reader, reviewId, "Motif audité", f.fetcher));
  assert.equal(f.calls.length, 0);
});

void test("reads are authenticated, uncached, UUID-bound and preserve exact large money", async () => {
  const f = seam(diagnosis);
  assert.equal(
    (await readSavingsDiagnosis(session, "WITHDRAWAL", op, f.fetcher)).amount,
    "9007199254740993",
  );
  assert.equal(
    f.calls[0]?.url,
    `https://api.test/v1/admin/savings/reconciliation/withdrawals/${op}`,
  );
  const first = f.calls[0];
  assert.ok(first);
  assert.equal(first.init.cache, "no-store");
  assert.deepEqual(first.init.headers, { authorization: "Bearer test-token" });
  await assert.rejects(readSavingsDiagnosis(session, "WITHDRAWAL", "../../x", f.fetcher));
  assert.equal(f.calls.length, 1);
  await assert.rejects(
    readSavingsDiagnosis(session, "WITHDRAWAL", op, seam({ ...diagnosis, id: maker }).fetcher),
  );
  assert.equal((await readSavingsReview(session, reviewId, seam(review).fetcher)).id, reviewId);
});

void test("proposal, decision and repair use separate endpoints without caller-controlled actor", async () => {
  const p = seam(review);
  await proposeSavingsReview(session, "WITHDRAWAL", op, " Motif audité ", p.fetcher);
  const proposalBody = p.calls[0]?.init.body;
  assert.ok(typeof proposalBody === "string");
  assert.deepEqual(JSON.parse(proposalBody), {
    kind: "WITHDRAWAL",
    operationId: op,
    reason: "Motif audité",
  });
  const approved = {
      ...review,
      status: "APPROVED",
      reviewedByUserId: checker,
      reviewedAt: now,
      reviewReason: "Motif audité",
    },
    d = seam(approved);
  await decideSavingsReview(session, reviewId, true, "Motif audité", d.fetcher);
  assert.ok(d.calls[0]?.url.endsWith(`/reviews/${reviewId}/decision`));
  const r = seam(receipt);
  await repairSavingsReview(session, reviewId, "Motif audité", r.fetcher);
  assert.ok(r.calls[0]?.url.endsWith(`/reviews/${reviewId}/repair`));
  const repairBody = r.calls[0]?.init.body;
  assert.ok(typeof repairBody === "string");
  assert.deepEqual(JSON.parse(repairBody), { reason: "Motif audité" });
});

void test("only a genuine 404 means no receipt; forbidden, stale or malformed results never mean success", async () => {
  assert.equal(await readSavingsResolution(session, reviewId, seam({}, 404).fetcher), null);
  await assert.rejects(readSavingsResolution(session, reviewId, seam({}, 403).fetcher));
  const conflict = seam({}, 409);
  await assert.rejects(repairSavingsReview(session, reviewId, "Motif audité", conflict.fetcher));
  assert.equal(conflict.calls.length, 1);
  await assert.rejects(
    repairSavingsReview(
      session,
      reviewId,
      "Motif audité",
      seam({ ...receipt, reviewId: maker }).fetcher,
    ),
  );
  await assert.rejects(
    decideSavingsReview(session, reviewId, true, "Motif audité", seam(review).fetcher),
  );
});

void test("unsafe responses reject numeric money, false repair claims, wrong target and self approval", () => {
  for (const change of [
    { amount: 9007199254740992 },
    { amount: "1.2" },
    { proof: "UNKNOWN" },
    { canRepairAutomatically: true },
  ])
    assert.throws(() => parseSavingsDiagnosis({ ...diagnosis, ...change }));
  assert.throws(() => parseSavingsReview({ ...review, ruleRunId: maker }));
  assert.throws(() =>
    parseSavingsReview({
      ...review,
      status: "APPROVED",
      reviewedByUserId: maker,
      reviewedAt: now,
      reviewReason: "Motif audité",
    }),
  );
  for (const change of [
    { moneyMoved: true },
    { metadataRepaired: false },
    { requiresReview: true },
    { ledgerLinked: false },
    { status: "PENDING" },
  ])
    assert.throws(() =>
      parseSavingsResolution({ ...receipt, outcome: { ...receipt.outcome, ...change } }),
    );
});

void test("automatic occurrence uses its own route and cannot masquerade as a withdrawal", async () => {
  const run = { ...diagnosis, kind: "RULE_RUN", status: "FAILED" },
    f = seam(run);
  assert.equal((await readSavingsDiagnosis(session, "RULE_RUN", op, f.fetcher)).kind, "RULE_RUN");
  assert.ok(f.calls[0]?.url.endsWith(`/rule-runs/${op}`));
  const runReview = { ...review, diagnosis: run, withdrawalRequestId: null, ruleRunId: op };
  assert.equal(
    (await proposeSavingsReview(session, "RULE_RUN", op, "Motif audité", seam(runReview).fetcher))
      .ruleRunId,
    op,
  );
  assert.throws(() =>
    parseSavingsReview({ ...review, diagnosis: { ...diagnosis, requiresReview: false } }),
  );
  assert.throws(() =>
    parseSavingsResolution({ ...receipt, executedAt: "2026-02-31T12:00:00.000Z" }),
  );
});

void test("invalid reasons do not dispatch mutations and no raw evidence is projected into Control", async () => {
  const f = seam(review);
  await assert.rejects(proposeSavingsReview(session, "WITHDRAWAL", op, "   ", f.fetcher));
  assert.equal(f.calls.length, 0);
  const parsed = parseSavingsReview({ ...review, evidenceHash: "private", requestHash: "private" });
  assert.ok(!JSON.stringify(parsed).includes("private"));
});

void test("unsafe API origins are rejected before sending bearer credentials", async () => {
  const f = seam(diagnosis);
  for (const apiBaseUrl of [
    "http://api.test",
    "https://user:secret@api.test",
    "https://api.test/?token=x",
    "https://api.test/#x",
    "https://api.test/prefix",
    "file:///tmp/api",
  ]) {
    await assert.rejects(
      readSavingsDiagnosis({ ...session, apiBaseUrl }, "WITHDRAWAL", op, f.fetcher),
    );
  }
  assert.equal(f.calls.length, 0);
  await readSavingsDiagnosis(
    { ...session, apiBaseUrl: "http://127.0.0.1:4000" },
    "WITHDRAWAL",
    op,
    f.fetcher,
  );
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0]?.init.credentials, "omit");
});

void test("Control renders explicit audit confirmation without mock data and hides the workspace without access", () => {
  const html = renderToStaticMarkup(createElement(SavingsReconciliationWorkspace, { session }));
  assert.match(html, /Réconciliation/);
  assert.match(html, /Référence UUID/);
  assert.match(html, /type="checkbox"/);
  assert.match(html, /justification/i);
  assert.ok(!html.includes("test-token"));
  assert.ok(!html.includes("9007199254740993"));
  assert.equal(
    renderToStaticMarkup(
      createElement(SavingsReconciliationWorkspace, {
        session: { ...session, access: { ...session.access, mfaVerified: false } },
      }),
    ),
    "",
  );
});
