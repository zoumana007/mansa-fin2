import assert from "node:assert/strict";
import test from "node:test";
import {
  incidentReviewActions,
  listIncidentQueue,
} from "../src/tontine/tontine-incident-review-client";

void test("review actions follow server lifecycle and closed or unknown states have none", () => {
  assert.deepEqual(incidentReviewActions("REPORTED"), ["REQUEST_EVIDENCE", "BEGIN_REVIEW"]);
  assert.deepEqual(incidentReviewActions("EVIDENCE_REQUIRED"), ["BEGIN_REVIEW"]);
  assert.deepEqual(incidentReviewActions("UNDER_REVIEW"), ["APPROVE", "REJECT"]);
  assert.deepEqual(incidentReviewActions("APPROVED"), ["CLOSE"]);
  assert.deepEqual(incidentReviewActions("REJECTED"), ["CLOSE"]);
  assert.deepEqual(incidentReviewActions("CLOSED"), []);
  assert.deepEqual(incidentReviewActions("unknown"), []);
});

void test("queue requires MFA and compliance permission before fetching", async () => {
  let calls = 0;
  const fetcher = (() => {
    calls++;
    return Promise.resolve(new Response('{"items":[],"nextCursor":null}'));
  }) as typeof fetch;
  const session = {
    apiBaseUrl: "https://api.mansa.test",
    accessToken: "test",
    access: {
      authenticated: true,
      mfaVerified: false,
      permissions: new Set(["tontine.compliance.review"]),
    },
  };
  await assert.rejects(listIncidentQueue(session, { environment: "development" }, fetcher));
  assert.equal(calls, 0);
  let requestUrl = "";
  const authorized = { ...session, access: { ...session.access, mfaVerified: true } };
  await listIncidentQueue(
    authorized,
    { environment: "development", countryCode: "ML" },
    (input: URL | RequestInfo, init?: RequestInit) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      assert.equal(init?.cache, "no-store");
      assert.equal(init.redirect, "error");
      return Promise.resolve(new Response('{"items":[],"nextCursor":null}'));
    },
  );
  assert.match(requestUrl, /review\/member-incidents\?environment=development&countryCode=ML/);
});
