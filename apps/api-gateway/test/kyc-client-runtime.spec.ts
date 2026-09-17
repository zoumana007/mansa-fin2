import assert from "node:assert/strict";
import test from "node:test";

import { KycService } from "../src/kyc/kyc.service.js";

function serviceFor(profile: Record<string, unknown> | null) {
  const prisma = {
    kycProfile: {
      findUnique: () => Promise.resolve(profile),
    },
  };
  return new KycService(prisma as never);
}

void test("KYC runtime starts empty without exposing a fake provider", async () => {
  const runtime = await serviceFor(null).getClientRuntime("user-1");
  assert.equal(runtime.state, "START");
  assert.equal(runtime.providerConfigured, false);
  assert.equal(runtime.providerCaptureAvailable, false);
  assert.deepEqual(runtime.allowedActions, ["START", "REFRESH", "CONTACT_SUPPORT"]);
});

void test("KYC runtime keeps IN_PROGRESS waiting for a real provider", async () => {
  const runtime = await serviceFor({
    countryCode: "ML",
    level: "NONE",
    requestedLevel: "LEVEL_1",
    status: "IN_PROGRESS",
    decisionReason: null,
    submittedAt: null,
    reviewedAt: null,
    expiresAt: null,
  }).getClientRuntime("user-1");

  assert.equal(runtime.state, "WAITING_PROVIDER");
  assert.equal(runtime.providerConfigured, false);
  assert.equal(runtime.providerCaptureAvailable, false);
  assert.equal(runtime.profile?.countryCode, "ML");
});

void test("KYC runtime exposes approved state without provider capture", async () => {
  const runtime = await serviceFor({
    countryCode: "ML",
    level: "LEVEL_1",
    requestedLevel: "LEVEL_1",
    status: "APPROVED",
    decisionReason: "verified",
    submittedAt: new Date("2026-09-10T10:00:00Z"),
    reviewedAt: new Date("2026-09-11T10:00:00Z"),
    expiresAt: null,
  }).getClientRuntime("user-1");

  assert.equal(runtime.state, "APPROVED");
  assert.equal(runtime.providerCaptureAvailable, false);
  assert.deepEqual(runtime.allowedActions, ["REFRESH", "CONTACT_SUPPORT"]);
});
