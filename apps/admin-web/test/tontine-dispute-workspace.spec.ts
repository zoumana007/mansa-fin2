import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { disputeReviewActions, readDisputeReview } from "../src/tontine/tontine-dispute-review";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set(["tontine.admin.resolve_dispute"]),
  },
};
const detail = {
  publicReference: "tndsp_test",
  type: "OTHER_ALLOWED",
  status: "RESOLVED",
  reason: "Motif du litige",
  subjectReference: null,
  openedAt: "2026-10-10T00:00:00Z",
  resolvedAt: "2026-10-10T01:00:00Z",
};
void test("dispute actions cover the existing lifecycle including finalization without mandatory appeal", () => {
  assert.deepEqual(disputeReviewActions("OPEN"), ["TRIAGE"]);
  assert.deepEqual(disputeReviewActions("TRIAGED"), ["REQUEST_EVIDENCE", "BEGIN_REVIEW"]);
  assert.deepEqual(disputeReviewActions("EVIDENCE_REQUESTED"), ["BEGIN_REVIEW"]);
  assert.deepEqual(disputeReviewActions("UNDER_REVIEW"), ["RESOLVE"]);
  assert.deepEqual(disputeReviewActions("RESOLVED"), ["ALLOW_APPEAL", "FINALIZE"]);
  assert.deepEqual(disputeReviewActions("APPEAL_ALLOWED"), ["FINALIZE"]);
  assert.deepEqual(disputeReviewActions("FINAL"), []);
  assert.deepEqual(disputeReviewActions("unknown"), []);
});
void test("review access is checked before fetching and uses the protected uncached route", async () => {
  let calls = 0;
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    calls++;
    assert.equal(input, "https://api.mansa.test/v1/tontines/tnt_test/disputes/tndsp_test/review");
    assert.equal(init?.cache, "no-store");
    assert.equal(init.redirect, "error");
    return Promise.resolve(new Response(JSON.stringify(detail)));
  }) as typeof fetch;
  for (const access of [
    { ...session.access, authenticated: false },
    { ...session.access, mfaVerified: false },
    { ...session.access, permissions: new Set<string>() },
  ])
    await assert.rejects(
      readDisputeReview({ ...session, access }, "tnt_test", "tndsp_test", fetcher),
    );
  assert.equal(calls, 0);
  assert.deepEqual(await readDisputeReview(session, "tnt_test", "tndsp_test", fetcher), detail);
});
void test("malformed, wrong-reference and failed detail responses cannot enable decisions", async () => {
  for (const value of [
    null,
    {},
    { ...detail, publicReference: "other" },
    { ...detail, status: "UNKNOWN" },
    { ...detail, openedAt: "invalid" },
  ]) {
    await assert.rejects(
      readDisputeReview(session, "group", "tndsp_test", () =>
        Promise.resolve(new Response(JSON.stringify(value))),
      ),
      /invalide/,
    );
  }
  await assert.rejects(
    readDisputeReview(session, "group", "tndsp_test", () =>
      Promise.resolve(new Response("{}", { status: 403 })),
    ),
    /accessible/,
  );
});
void test("Control mounts the workspace only with dedicated permission and keeps decision confirmation and stale-session protection", () => {
  const shell = readFileSync(
    new URL("../src/components/LockedAdminShell.tsx", import.meta.url),
    "utf8",
  );
  const workspace = readFileSync(
    new URL("../src/components/TontineDisputeWorkspace.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    shell,
    /isAuthorized && session.access.permissions.has\("tontine.admin.resolve_dispute"\)/,
  );
  assert.match(workspace, /Confirmer la décision/);
  assert.match(workspace, /Promise.all/);
  assert.match(workspace, /current.current === scope/);
  assert.match(workspace, /Rechargez le dossier/);
  assert.match(workspace, /readDisputeReview/);
});
