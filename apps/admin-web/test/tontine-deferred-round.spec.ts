import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TontineDeferredRoundWorkspace } from "../src/components/TontineDeferredRoundWorkspace";
import {
  canReadDeferredApplication,
  parseDeferredApplication,
  readDeferredForDecision,
  requestDeferredApplication,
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
