import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { TontineRefundInstructionsWorkspace } from "../src/components/TontineRefundInstructionsWorkspace";
import { TontineRefundConsentStatus } from "../src/components/TontineRefundConsentStatus";
import {
  parseRefundInstruction,
  parseRefundAssessment,
  readRefundAssessment,
  readRefundInstruction,
  prepareRefundInstruction,
  prepareAutomaticRefundInstruction,
  reviewRefundInstruction,
  reconcileRefundInstruction,
  refundReviewAvailable,
} from "../src/tontine/tontine-refund-instructions";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set(["tontine.compliance.review", "tontine.fraud.review"]),
  },
};
const context = { reference: "tnt_test", countryCode: "ML", environment: "SANDBOX" };
const reference = `tnrf_${"a".repeat(32)}`;
const row = {
  publicReference: reference,
  contributionReference: "contribution-test",
  amount: "6000",
  currencyCode: "XOF",
  reason: "Principal validé",
  status: "PENDING_REVIEW",
  complianceReviewed: false,
  fraudReviewed: false,
  executionAvailable: false,
  readiness: "REFUND_EXECUTION_NOT_IMPLEMENTED",
};
void test("Control automation notice never masquerades as paid or failed financial evidence", () => {
  const notice = { recordedAt: "2026-10-12T12:00:00.000Z", paymentStatus: "NOT_INFERRED" };
  assert.deepEqual(
    parseRefundInstruction({ ...row, automaticReviewNotice: notice }).automaticReviewNotice,
    notice,
  );
  for (const change of [
    { paymentStatus: "PAID" },
    { paymentStatus: "FAILED" },
    { recordedAt: "invalid" },
  ])
    assert.throws(() =>
      parseRefundInstruction({ ...row, automaticReviewNotice: { ...notice, ...change } }),
    );
});
void test("automatic instruction preparation has no editable amount and preserves scoped idempotent intent", async () => {
  const calls: unknown[] = [];
  const input = { note: row.reason, idempotencyKey: "auto-refund-control-key" };
  const fetcher: typeof fetch = (url, options) => {
    const path = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    assert.match(path, /automatic-refund-instructions$/);
    assert.ok(options);
    assert.equal(options.method, "POST");
    assert.equal(options.cache, "no-store");
    assert.equal(typeof options.body, "string");
    const body: unknown = JSON.parse(options.body as string);
    calls.push(body);
    return Promise.resolve(new Response(JSON.stringify(row), { status: 200 }));
  };
  assert.deepEqual(
    await prepareAutomaticRefundInstruction(
      session,
      context,
      row.contributionReference,
      input,
      fetcher,
    ),
    row,
  );
  assert.deepEqual(calls, [{ countryCode: "ML", environment: "SANDBOX", ...input }]);
});
const assessment = {
  contributionReference: row.contributionReference,
  tontineReference: context.reference,
  countryCode: "ML",
  environment: "SANDBOX",
  currencyCode: "XOF",
  amounts: {
    principal: "10000",
    charged: "11000",
    feesAndTaxes: "1000",
    authorizedRefundAmount: null,
  },
  originalPaymentVerified: true,
  refundExecutionAvailable: false,
  requiresManualDecision: true,
  hasReceivedTurn: false,
  checks: { unresolvedDisputes: 0, memberIncidents: 0, priorRefundTransactions: 0 },
  blockers: ["REFUND_EXECUTION_NOT_IMPLEMENTED"],
};
const consent = {
  publicReference: `tnd_${"b".repeat(32)}`,
  status: "APPROVED",
  sourceRoundNumber: 1,
  approvals: 2,
  votesReceived: 2,
  votesRequired: 2,
  expiresAt: "2026-12-01T00:00:00.000Z",
  expired: false,
  fundsReleased: false,
  executionAvailable: false,
};
void test("Control displays validated collective consent without financial execution controls", () => {
  const instruction = parseRefundInstruction({
    ...row,
    status: "APPROVED",
    complianceReviewed: true,
    fraudReviewed: true,
    collectiveConsent: consent,
  });
  const html = renderToStaticMarkup(createElement(TontineRefundConsentStatus, { instruction }));
  assert.match(html, /Consentement unanime enregistré/);
  assert.match(html, /consultez le règlement/);
  assert.match(html, /2.*2/);
  assert.doesNotMatch(html, /<button|<form/);
  assert.match(
    renderToStaticMarkup(
      createElement(TontineRefundConsentStatus, {
        instruction: { ...instruction, collectiveConsent: null },
      }),
    ),
    /Aucune proposition collective/,
  );
});
void test("Control rejects impossible consent votes, invalid origins and payment claims", () => {
  for (const change of [
    { approvals: 1 },
    { votesReceived: 3 },
    { fundsReleased: true },
    { executionAvailable: true },
    { sourceRoundNumber: 0 },
    { expiresAt: "invalid" },
    { expired: true },
    { publicReference: "internal-id" },
  ]) {
    assert.throws(
      () =>
        parseRefundInstruction({
          ...row,
          status: "APPROVED",
          complianceReviewed: true,
          fraudReviewed: true,
          collectiveConsent: { ...consent, ...change },
        }),
      /collectif/,
    );
  }
  assert.throws(() => parseRefundInstruction({ ...row, collectiveConsent: consent }), /collectif/);
});

void test("assessment and both review reads preserve protected context and opaque contribution references", async () => {
  await readRefundAssessment(session, context, row.contributionReference, (url, options) => {
    assert.equal(
      url,
      "https://api.mansa.test/v1/tontines/tnt_test/contributions/contribution-test/refund-assessment?countryCode=ML&environment=SANDBOX",
    );
    assert.equal(options?.cache, "no-store");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer test-token");
    return Promise.resolve(Response.json(assessment));
  });
  for (const phase of ["COMPLIANCE", "FRAUD"] as const) {
    await readRefundInstruction(session, context, reference, phase, (url) => {
      assert.ok(typeof url === "string");
      assert.match(
        url,
        new RegExp(`/${phase === "COMPLIANCE" ? "compliance" : "fraud"}\\?countryCode=ML`),
      );
      return Promise.resolve(Response.json(row));
    });
  }
});

void test("preparation preserves one idempotency key and confirms immutable intent", async () => {
  const payload = { amount: "6000", note: " Principal validé ", idempotencyKey: "refund-key-001" };
  let calls = 0;
  const fetcher: typeof fetch = (_url, options) => {
    calls++;
    assert.equal(options?.method, "POST");
    assert.equal(typeof options.body, "string");
    assert.deepEqual(JSON.parse(options.body as string), {
      countryCode: "ML",
      environment: "SANDBOX",
      amount: "6000",
      note: "Principal validé",
      idempotencyKey: "refund-key-001",
    });
    return Promise.resolve(Response.json(row));
  };
  await prepareRefundInstruction(session, context, row.contributionReference, payload, fetcher);
  await prepareRefundInstruction(session, context, row.contributionReference, payload, fetcher);
  assert.equal(calls, 2); // Explicit calls only; no retry loop in the transport.
  await assert.rejects(
    prepareRefundInstruction(session, context, row.contributionReference, payload, () =>
      Promise.resolve(Response.json({ ...row, amount: "7000" })),
    ),
  );
});

void test("phase permissions and MFA fail before requests; fraud does not gain preparation access", async () => {
  let calls = 0;
  const fetcher = () => {
    calls++;
    return Promise.resolve(Response.json(row));
  };
  for (const access of [
    { ...session.access, authenticated: false },
    { ...session.access, mfaVerified: false },
    { ...session.access, permissions: new Set<string>() },
  ])
    await assert.rejects(
      readRefundInstruction({ ...session, access }, context, reference, "COMPLIANCE", fetcher),
    );
  const fraud = {
    ...session,
    access: { ...session.access, permissions: new Set(["tontine.fraud.review"]) },
  };
  await assert.rejects(readRefundAssessment(fraud, context, row.contributionReference, fetcher));
  await assert.rejects(
    prepareRefundInstruction(
      fraud,
      context,
      row.contributionReference,
      { amount: "6000", note: "Principal validé", idempotencyKey: "refund-key" },
      fetcher,
    ),
  );
  for (const apiBaseUrl of [
    "http://api.mansa.test",
    "https://user:pass@api.mansa.test",
    "https://api.mansa.test?x=1",
  ])
    await assert.rejects(
      readRefundInstruction({ ...session, apiBaseUrl }, context, reference, "FRAUD", fetcher),
    );
  assert.equal(calls, 0);
});

void test("malformed, paid, substituted or unbalanced responses cannot enable decisions", async () => {
  for (const value of [
    null,
    {},
    { ...row, status: "PAID" },
    { ...row, executionAvailable: true },
    { ...row, status: "APPROVED" },
    { ...row, fraudReviewed: true },
  ])
    assert.throws(() => parseRefundInstruction(value));
  assert.throws(() =>
    parseRefundAssessment({ ...assessment, amounts: { ...assessment.amounts, charged: "1" } }),
  );
  assert.throws(() => parseRefundAssessment({ ...assessment, checks: {} }));
  const funds = {
    accountingBalance: "10000",
    committedToRounds: "10000",
    fundingShortfall: "0",
    unattributedBalance: "0",
    releaseAuthorized: false,
    authorizedReleasedAmount: null,
    protectionKind: "DERIVED_ROUND_COMMITMENTS_NOT_CENTRAL_HOLDS",
  };
  assert.equal(
    parseRefundAssessment({ ...assessment, fundProtection: funds }).fundProtection
      ?.committedToRounds,
    "10000",
  );
  assert.throws(() =>
    parseRefundAssessment({ ...assessment, fundProtection: { ...funds, releaseAuthorized: true } }),
  );
  assert.throws(() =>
    parseRefundAssessment({
      ...assessment,
      fundProtection: { ...funds, fundingShortfall: "1000" },
    }),
  );
  await assert.rejects(
    readRefundAssessment(session, context, row.contributionReference, () =>
      Promise.resolve(Response.json({ ...assessment, countryCode: "FR" })),
    ),
  );
  await assert.rejects(
    readRefundInstruction(session, context, reference, "COMPLIANCE", () =>
      Promise.resolve(Response.json({ ...row, publicReference: `tnrf_${"b".repeat(32)}` })),
    ),
  );
  assert.throws(() =>
    reconcileRefundInstruction(
      parseRefundInstruction(row),
      parseRefundInstruction({ ...row, reason: "Autre motif" }),
    ),
  );
});

void test("review order, definitive states and approval confirmation remain strict", async () => {
  const initial = parseRefundInstruction(row);
  assert.equal(refundReviewAvailable(initial, "COMPLIANCE"), true);
  assert.equal(refundReviewAvailable(initial, "FRAUD"), false);
  const compliance = { ...row, complianceReviewed: true };
  assert.equal(refundReviewAvailable(parseRefundInstruction(compliance), "FRAUD"), true);
  const approved = { ...compliance, fraudReviewed: true, status: "APPROVED" };
  assert.equal(refundReviewAvailable(parseRefundInstruction(approved), "COMPLIANCE"), false);
  await reviewRefundInstruction(
    session,
    context,
    reference,
    "FRAUD",
    "APPROVE",
    "Fraude validée",
    () => Promise.resolve(Response.json(approved)),
  );
  await assert.rejects(
    reviewRefundInstruction(session, context, reference, "COMPLIANCE", "APPROVE", "Validé", () =>
      Promise.resolve(Response.json({ ...compliance, status: "REJECTED" })),
    ),
  );
  let calls = 0;
  await assert.rejects(
    reviewRefundInstruction(session, context, reference, "COMPLIANCE", "REJECT", "Refus", () => {
      calls++;
      return Promise.resolve(new Response("", { status: 409 }));
    }),
  );
  assert.equal(calls, 1);
});

void test("Control renders role-specific forms, guards stale results and separates confirmations", async () => {
  const html = renderToStaticMarkup(createElement(TontineRefundInstructionsWorkspace, { session }));
  assert.match(html, /Instructions de remboursement Tontine/);
  assert.match(html, /règlement manuel/);
  assert.doesNotMatch(html, /test-token/);
  const denied = { ...session, access: { ...session.access, mfaVerified: false } };
  assert.equal(
    renderToStaticMarkup(createElement(TontineRefundInstructionsWorkspace, { session: denied })),
    "",
  );
  const fraud = {
    ...session,
    access: { ...session.access, permissions: new Set(["tontine.fraud.review"]) },
  };
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(TontineRefundInstructionsWorkspace, { session: fraud })),
    /Créer l’instruction/,
  );
  const source = await readFile(
    new URL("../src/components/TontineRefundInstructionsWorkspace.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /current\.current === scope && version === revision\.current/);
  assert.match(source, /intent\.input/);
  assert.match(source, /reconcileRefundInstruction/);
  for (const field of ["reviewConfirmed", "recoveryConfirmed"])
    assert.match(source, new RegExp(field));
});
