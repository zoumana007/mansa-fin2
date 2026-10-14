import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TontineDeferredRoundWorkspace } from "../src/components/TontineDeferredRoundWorkspace";
import type { RoundReplanDecision } from "../src/tontine/tontine-round-replan";
import {
  canReadDeferredApplication,
  parseDeferredApplication,
  readDeferredForDecision,
  requestDeferredApplication,
  deferredIntentConfirmed,
} from "../src/tontine/tontine-deferred-round";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set([
      "tontine.compliance.review",
      "tontine.fraud.review",
      "tontine.round.replan.apply",
    ]),
  },
};
const context = { reference: "tnt_test", countryCode: "ML", environment: "SANDBOX" };
const row = {
  publicReference: "tnda_test",
  decisionReference: "tnd_test",
  status: "APPROVED",
  roundNumber: 1,
  previousDueAt: "2026-01-01T00:00:00.000Z",
  newDueAt: "2099-01-01T00:00:00.000Z",
  previousGraceEndsAt: "2026-01-03T00:00:00.000Z",
  newGraceEndsAt: "2099-01-03T00:00:00.000Z",
  snapshotHash: "a".repeat(64),
  complianceReviewed: true,
  fraudReviewed: true,
  appliedAt: null,
  moneyMoved: false,
  payoutStillBlocked: true,
};
void test("Control deferral proof cannot claim money movement or loss of grace protection", () => {
  assert.deepEqual(parseDeferredApplication(row), row);
  for (const bad of [
    { ...row, moneyMoved: true },
    { ...row, payoutStillBlocked: false },
    { ...row, newGraceEndsAt: "2099-01-02" },
    { ...row, status: "APPLIED" },
    { ...row, fraudReviewed: false },
  ])
    assert.throws(() => parseDeferredApplication(bad));
  assert.equal(
    canReadDeferredApplication(
      {
        ...session,
        access: { ...session.access, permissions: new Set(["tontine.refund.execute"]) },
      },
      "EXECUTION",
    ),
    false,
  );
});
void test("Control sends only the displayed fingerprint, note and scoped context to date application", async () => {
  const result = await requestDeferredApplication(
    session,
    context,
    "tnda_test",
    "EXECUTION",
    {
      kind: "apply",
      expectedSnapshotHash: row.snapshotHash,
      note: "Application du report consenti",
    },
    (url, input) => {
      assert.match(
        typeof url === "string" ? url : url instanceof URL ? url.href : url.url,
        /deferred-applications\/tnda_test\/apply$/,
      );
      assert.ok(input);
      assert.equal(input.method, "POST");
      assert.equal(input.cache, "no-store");
      assert.equal(input.credentials, "omit");
      assert.equal(input.redirect, "error");
      assert.equal(typeof input.body, "string");
      assert.deepEqual(JSON.parse(input.body as string), {
        countryCode: "ML",
        environment: "SANDBOX",
        expectedSnapshotHash: row.snapshotHash,
        note: "Application du report consenti",
      });
      return Promise.resolve(
        Response.json({ ...row, status: "APPLIED", appliedAt: new Date().toISOString() }),
      );
    },
  );
  assert.equal(result.moneyMoved, false);
  assert.equal(result.status, "APPLIED");
  await assert.rejects(
    requestDeferredApplication(session, context, "tnda_test", "EXECUTION", "read", () =>
      Promise.resolve(Response.json({ ...row, publicReference: "tnda_other" })),
    ),
  );
});
void test("unknown preparation is looked up by decision without a mutation; MFA and TLS fail closed", async () => {
  const seen: string[] = [];
  const found = await readDeferredForDecision(session, context, "tnd_test", (url, input) => {
    seen.push(typeof url === "string" ? url : url instanceof URL ? url.href : url.url);
    assert.equal(input?.method, "GET");
    assert.ok(input);
    assert.equal(input.cache, "no-store");
    return Promise.resolve(Response.json(row));
  });
  assert.equal(found?.publicReference, "tnda_test");
  assert.match(seen[0] ?? "", /refund-replans\/tnd_test\/deferred-application\?/);
  assert.equal(
    await readDeferredForDecision(session, context, "tnd_test", () =>
      Promise.resolve(Response.json(null)),
    ),
    null,
  );
  await assert.rejects(
    readDeferredForDecision(
      { ...session, access: { ...session.access, mfaVerified: false } },
      context,
      "tnd_test",
    ),
  );
  await assert.rejects(
    readDeferredForDecision({ ...session, apiBaseUrl: "http://remote.test" }, context, "tnd_test"),
  );
});
void test("workspace keeps existing Control presentation, explicit date-only wording and role isolation", () => {
  const html = renderToStaticMarkup(createElement(TontineDeferredRoundWorkspace, { session }));
  assert.match(html, /Appliquer un report consenti/);
  assert.match(html, /ne réduit pas son montant contractuel/);
  assert.equal(
    renderToStaticMarkup(
      createElement(TontineDeferredRoundWorkspace, {
        session: { ...session, access: { ...session.access, mfaVerified: false } },
      }),
    ),
    "",
  );
});
void test("uncertain review and apply remain quarantined until the same operation is proven", () => {
  const proof = parseDeferredApplication(row);
  const apply = { kind: "apply" as const, proof };
  assert.equal(deferredIntentConfirmed(apply, null), false);
  assert.equal(deferredIntentConfirmed(apply, proof), false);
  const applied = parseDeferredApplication({
    ...row,
    status: "APPLIED",
    appliedAt: "2026-10-14T00:00:00.000Z",
  });
  assert.equal(deferredIntentConfirmed(apply, applied), true);
  for (const changed of [
    { ...applied, publicReference: "tnda_other" },
    { ...applied, snapshotHash: "b".repeat(64) },
    { ...applied, decisionReference: "tnd_other" },
  ])
    assert.equal(deferredIntentConfirmed(apply, changed), false);
  const pending = parseDeferredApplication({
    ...row,
    status: "PENDING_REVIEW",
    complianceReviewed: false,
    fraudReviewed: false,
  });
  const approve = {
    kind: "review" as const,
    phase: "COMPLIANCE" as const,
    approve: true,
    proof: pending,
  };
  assert.equal(deferredIntentConfirmed(approve, pending), false);
  const reviewed = { ...pending, complianceReviewed: true };
  assert.equal(deferredIntentConfirmed(approve, reviewed), true);
  const rejected = { ...reviewed, status: "REJECTED" as const };
  assert.equal(deferredIntentConfirmed(approve, rejected), false);
  assert.equal(deferredIntentConfirmed({ ...approve, approve: false }, reviewed), false);
  assert.equal(deferredIntentConfirmed({ ...approve, approve: false }, rejected), true);
  assert.equal(deferredIntentConfirmed({ ...approve, phase: "FRAUD" }, reviewed), false);
});
void test("unknown preparation cannot be cleared by absence or a substituted date or decision", () => {
  const plan: RoundReplanDecision = {
    publicReference: "tnd_test",
    status: "APPROVED",
    expiresAt: "2099-01-01T00:00:00.000Z",
    executionAvailable: false,
    requiresNewPayoutReviews: true,
    payload: {
      version: 1,
      roundNumber: 1,
      countryCode: "ML",
      environment: "SANDBOX",
      currencyCode: "XOF",
      originalGross: "20000",
      remainingGross: "15000",
      refundedPrincipal: "5000",
      previousDueAt: row.previousDueAt,
      newDueAt: row.newDueAt,
      mode: "DEFER",
      reason: "Report consenti",
      snapshotHash: "b".repeat(64),
      evidenceHash: "c".repeat(64),
    },
  };
  const intent = { kind: "prepare" as const, plan };
  const proof = parseDeferredApplication(row);
  assert.equal(deferredIntentConfirmed(intent, null), false);
  assert.equal(deferredIntentConfirmed(intent, proof), true);
  assert.equal(
    deferredIntentConfirmed(intent, { ...proof, decisionReference: "tnd_other" }),
    false,
  );
  assert.equal(deferredIntentConfirmed(intent, { ...proof, roundNumber: 2 }), false);
  assert.equal(
    deferredIntentConfirmed(
      {
        ...intent,
        plan: { ...plan, payload: { ...plan.payload, newDueAt: "2099-01-02T00:00:00.000Z" } },
      },
      proof,
    ),
    false,
  );
});
