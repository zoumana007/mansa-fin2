import assert from "node:assert/strict";
import test from "node:test";
import type { AdminAccessContext } from "../src/auth/access-policy";
import { canReadKyc, canReadKycAudit, canReviewKyc } from "../src/kyc/kyc-access";
import {
  ControlAccessError,
  listKycAudit,
  listKycProfiles,
  reviewKycProfile,
} from "../src/kyc/kyc-client";

function access(permissions: string[], mfaVerified = true): AdminAccessContext {
  return { authenticated: true, mfaVerified, permissions: new Set(permissions) };
}

void test("KYC capabilities require MFA and their exact permission", () => {
  assert.equal(canReadKyc(access(["kyc.read"], false)), false);
  assert.equal(canReadKyc(access(["kyc.review"])), false);
  assert.equal(canReadKyc(access(["kyc.read"])), true);
  assert.equal(canReviewKyc(access(["kyc.review"])), true);
  assert.equal(canReadKycAudit(access(["kyc.audit.read"])), true);
});

void test("KYC data is never fetched when local Control access is denied", async () => {
  let called = false;
  const fetcher = (() => {
    called = true;
    return Promise.resolve(new Response("[]"));
  }) as typeof fetch;
  const session = {
    accessToken: "admin-token",
    apiBaseUrl: "https://api.mansa.test",
    access: access(["kyc.read"], false),
  };

  await assert.rejects(listKycProfiles(session, fetcher), ControlAccessError);
  assert.equal(called, false);
});

void test("KYC review and audit use separate least-privilege endpoints", async () => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, init });
    return Promise.resolve(
      new Response(JSON.stringify(url.endsWith("/audit") ? [] : { id: "profile-id" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;
  const reviewSession = {
    accessToken: "admin-token",
    apiBaseUrl: "https://api.mansa.test/",
    access: access(["kyc.review"]),
  };
  const auditSession = { ...reviewSession, access: access(["kyc.audit.read"]) };

  await reviewKycProfile(
    reviewSession,
    "profile-id",
    {
      decision: "ADDITIONAL_INFORMATION_REQUIRED",
      reason: "Document illisible",
      expectedVersion: 3,
    },
    fetcher,
  );
  await listKycAudit(auditSession, fetcher);

  const reviewCall = calls[0];
  const auditCall = calls[1];
  assert.ok(reviewCall !== undefined && auditCall !== undefined);
  assert.equal(reviewCall.url, "https://api.mansa.test/v1/kyc/profile-id/review");
  assert.ok(reviewCall.init !== undefined);
  assert.equal(reviewCall.init.method, "POST");
  assert.equal(reviewCall.init.cache, "no-store");
  if (typeof reviewCall.init.body !== "string") assert.fail("Review body must be JSON");
  assert.deepEqual(JSON.parse(reviewCall.init.body), {
    decision: "ADDITIONAL_INFORMATION_REQUIRED",
    reason: "Document illisible",
    expectedVersion: 3,
  });
  assert.equal(auditCall.url, "https://api.mansa.test/v1/kyc/audit");
  assert.ok(auditCall.init !== undefined);
  assert.equal(auditCall.init.cache, "no-store");
  assert.equal(new Headers(auditCall.init.headers).get("authorization"), "Bearer admin-token");
});
