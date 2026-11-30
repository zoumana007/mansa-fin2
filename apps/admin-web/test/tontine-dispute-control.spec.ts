import assert from "node:assert/strict";
import test from "node:test";
import type { AdminAccessContext } from "../src/auth/access-policy";
import {
  canResolveTontineDisputes,
  canReviewTontineMemberIncidents,
} from "../src/tontine/tontine-dispute-access";
import {
  listTontineDisputeEvidenceForReview,
  listTontineMemberIncidentEvidenceForReview,
  TontineDisputeControlAccessError,
  transitionTontineDispute,
  transitionTontineMemberIncident,
} from "../src/tontine/tontine-dispute-control-client";

function access(permissions: string[], mfaVerified = true): AdminAccessContext {
  return { authenticated: true, mfaVerified, permissions: new Set(permissions) };
}

void test("Tontine dispute treatment requires MFA and its dedicated permission", () => {
  assert.equal(canResolveTontineDisputes(access(["tontine.admin.resolve_dispute"], false)), false);
  assert.equal(canResolveTontineDisputes(access([])), false);
  assert.equal(canResolveTontineDisputes(access(["tontine.admin.resolve_dispute"])), true);
});

void test("Tontine death and incapacity review requires its dedicated compliance permission", () => {
  assert.equal(
    canReviewTontineMemberIncidents(access(["tontine.compliance.review"], false)),
    false,
  );
  assert.equal(canReviewTontineMemberIncidents(access(["tontine.admin.resolve_dispute"])), false);
  assert.equal(canReviewTontineMemberIncidents(access(["tontine.compliance.review"])), true);
});

void test("Control sends an audited dispute transition only when locally authorized", async () => {
  const session = {
    accessToken: "admin-token",
    apiBaseUrl: "https://api.mansa.test/",
    access: access(["tontine.admin.resolve_dispute"]),
  };
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    calls.push({
      url: typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url,
      init,
    });
    return Promise.resolve(
      new Response(JSON.stringify({ publicReference: "tndsp_reference", status: "TRIAGED" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  const result = await transitionTontineDispute(
    session,
    "tnt_reference",
    "tndsp_reference",
    "TRIAGE",
    undefined,
    fetcher,
  );

  assert.deepEqual(result, { publicReference: "tndsp_reference", status: "TRIAGED" });
  const request = calls[0];
  if (request === undefined) assert.fail("Dispute transition request is missing");
  const init = request.init;
  if (init === undefined) assert.fail("Dispute transition request options are missing");
  assert.equal(
    request.url,
    "https://api.mansa.test/v1/tontines/tnt_reference/disputes/tndsp_reference/review",
  );
  assert.equal(init.method, "POST");
  if (typeof init.body !== "string") assert.fail("Dispute transition body must be JSON");
  assert.deepEqual(JSON.parse(init.body), { action: "TRIAGE" });
  await assert.rejects(
    transitionTontineDispute(
      { ...session, access: access([]) },
      "tnt_reference",
      "tndsp_reference",
      "TRIAGE",
      undefined,
      fetcher,
    ),
    TontineDisputeControlAccessError,
  );
});

void test("Control reads evidence metadata from the protected review endpoint", async () => {
  const session = {
    accessToken: "admin-token",
    apiBaseUrl: "https://api.mansa.test",
    access: access(["tontine.admin.resolve_dispute"]),
  };
  let requestedUrl = "";
  const fetcher = ((input: URL | RequestInfo) => {
    requestedUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  await listTontineDisputeEvidenceForReview(session, "tnt_reference", "tndsp_reference", fetcher);

  assert.equal(
    requestedUrl,
    "https://api.mansa.test/v1/tontines/tnt_reference/disputes/tndsp_reference/evidence/review",
  );
});

void test("Control forwards an operator note for a dispute resolution", async () => {
  const session = {
    accessToken: "admin-token",
    apiBaseUrl: "https://api.mansa.test",
    access: access(["tontine.admin.resolve_dispute"]),
  };
  let requestBody = "";
  const fetcher = ((_input: URL | RequestInfo, init?: RequestInit) => {
    requestBody = typeof init?.body === "string" ? init.body : "";
    return Promise.resolve(
      new Response(JSON.stringify({ publicReference: "tndsp_reference", status: "RESOLVED" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  await transitionTontineDispute(
    session,
    "tnt_reference",
    "tndsp_reference",
    "RESOLVE",
    "Décision documentée",
    fetcher,
  );

  assert.equal(requestBody, JSON.stringify({ action: "RESOLVE", note: "Décision documentée" }));
});

void test("Control routes a compliance-reviewed member incident to its protected endpoint", async () => {
  const session = {
    accessToken: "admin-token",
    apiBaseUrl: "https://api.mansa.test",
    access: access(["tontine.compliance.review"]),
  };
  let requestedUrl = "";
  let requestBody = "";
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestedUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requestBody = typeof init?.body === "string" ? init.body : "";
    return Promise.resolve(
      new Response(
        JSON.stringify({ publicReference: "tni_reference", status: "APPROVED", nextAction: null }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;

  await transitionTontineMemberIncident(
    session,
    "tnt_reference",
    "tni_reference",
    "APPROVE",
    "Preuves validées.",
    fetcher,
  );
  await listTontineMemberIncidentEvidenceForReview(
    session,
    "tnt_reference",
    "tni_reference",
    fetcher,
  );

  assert.equal(
    requestedUrl,
    "https://api.mansa.test/v1/tontines/tnt_reference/member-incidents/tni_reference/evidence/review",
  );
  assert.equal(requestBody, "");
});
