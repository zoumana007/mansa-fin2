import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TontineRoundReplanWorkspace } from "../src/components/TontineRoundReplanWorkspace";
import {
  parseRoundReplanPreview,
  parseRoundReplanDecision,
  requestRoundReplan,
} from "../src/tontine/tontine-round-replan";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set(["tontine.compliance.review"]),
  },
};
const context = { reference: "tnt_test", countryCode: "ML", environment: "SANDBOX" };
const evidence = {
  version: 1 as const,
  roundNumber: 1,
  ...context,
  currencyCode: "XOF",
  originalGross: "20000",
  remainingGross: "15000",
  refundedPrincipal: "5000",
  previousDueAt: "2026-01-01T00:00:00Z",
  evidenceHash: "a".repeat(64),
};
const preview = {
  ...evidence,
  executionAvailable: false as const,
  requiresNewPayoutReviews: true as const,
};
const decision = {
  publicReference: "tnd_test",
  status: "VOTING",
  expiresAt: "2099-01-01T00:00:00Z",
  executionAvailable: false,
  requiresNewPayoutReviews: true,
  payload: {
    ...evidence,
    mode: "REDUCED_PAYOUT",
    newDueAt: null,
    reason: "Montant réduit consenti",
    snapshotHash: "b".repeat(64),
  },
};
void test("Control contract never equates consent with execution and rejects unbalanced or substituted evidence", async () => {
  assert.deepEqual(parseRoundReplanPreview(preview), preview);
  assert.deepEqual(parseRoundReplanDecision(decision), decision);
  assert.equal(
    parseRoundReplanDecision({ ...decision, status: "EXECUTED" }).payload.mode,
    "REDUCED_PAYOUT",
  );
  for (const bad of [
    { ...preview, remainingGross: "16000" },
    { ...preview, executionAvailable: true },
    { ...preview, requiresNewPayoutReviews: false },
  ])
    assert.throws(() => parseRoundReplanPreview(bad));
  assert.throws(() => parseRoundReplanDecision({ ...decision, status: "PAID" }));
  await assert.rejects(
    requestRoundReplan(session, context, 1, "preview", () =>
      Promise.resolve(Response.json({ ...preview, countryCode: "FR" })),
    ),
  );
});
void test("explicit Control proposal carries preview fingerprint and private authenticated context", async () => {
  const action = {
    mode: "REDUCED_PAYOUT" as const,
    note: "Montant réduit consenti",
    expiresAt: "2099-01-01T00:00:00Z",
    expectedEvidenceHash: preview.evidenceHash,
  };
  const result = await requestRoundReplan(session, context, 1, action, (url, input) => {
    assert.match(
      typeof url === "string" ? url : url instanceof URL ? url.href : url.url,
      /rounds\/1\/refund-replans$/,
    );
    assert.ok(input);
    assert.equal(input.method, "POST");
    assert.equal(input.cache, "no-store");
    assert.equal(input.credentials, "omit");
    assert.equal(input.redirect, "error");
    assert.equal(typeof input.body, "string");
    assert.deepEqual(JSON.parse(input.body as string), {
      ...action,
      countryCode: "ML",
      environment: "SANDBOX",
    });
    return Promise.resolve(Response.json(decision));
  });
  assert.deepEqual(result, decision);
  assert.equal(
    await requestRoundReplan(session, context, 1, "read", () =>
      Promise.resolve(Response.json(null)),
    ),
    null,
  );
  let calls = 0;
  await assert.rejects(
    requestRoundReplan(
      { ...session, access: { ...session.access, mfaVerified: false } },
      context,
      1,
      action,
      () => {
        calls += 1;
        return Promise.resolve(Response.json(decision));
      },
    ),
  );
  assert.equal(calls, 0);
});
void test("workspace uses existing Control shell and does not offer execution or bypass MFA", () => {
  const html = renderToStaticMarkup(createElement(TontineRoundReplanWorkspace, { session }));
  assert.match(html, /Tour après remboursement/);
  assert.match(html, /Consulter et rapprocher/);
  assert.doesNotMatch(html, /Exécuter le paiement/);
  assert.equal(
    renderToStaticMarkup(
      createElement(TontineRoundReplanWorkspace, {
        session: { ...session, access: { ...session.access, mfaVerified: false } },
      }),
    ),
    "",
  );
});
