import assert from "node:assert/strict";
import test from "node:test";

import { parseKycRuntime } from "../src/api/kyc.js";

const capabilityProfile = {
  countryCode: "ML",
  level: "NONE",
  requestedLevel: "LEVEL_1",
  status: "IN_PROGRESS",
  decisionReason: null,
  submittedAt: null,
  reviewedAt: null,
  expiresAt: null,
};

void test("mobile KYC accepts waiting provider state without capture", () => {
  const runtime = parseKycRuntime({
    schemaVersion: 1,
    state: "WAITING_PROVIDER",
    providerConfigured: false,
    providerCaptureAvailable: false,
    profile: capabilityProfile,
    allowedActions: ["REFRESH", "CONTACT_SUPPORT"],
    message: "Provider pending",
  });
  assert.equal(runtime.state, "WAITING_PROVIDER");
  assert.equal(runtime.providerCaptureAvailable, false);
});

void test("mobile KYC rejects capture without configured provider", () => {
  assert.throws(
    () =>
      parseKycRuntime({
        schemaVersion: 1,
        state: "WAITING_PROVIDER",
        providerConfigured: false,
        providerCaptureAvailable: true,
        profile: capabilityProfile,
        allowedActions: ["REFRESH"],
        message: "invalid",
      }),
    /Capture KYC incohérente/,
  );
});

void test("mobile KYC rejects unknown runtime actions", () => {
  assert.throws(
    () =>
      parseKycRuntime({
        schemaVersion: 1,
        state: "START",
        providerConfigured: false,
        providerCaptureAvailable: false,
        profile: null,
        allowedActions: ["UPLOAD_RAW_DOCUMENT"],
        message: "invalid",
      }),
    /Action KYC non supportée/,
  );
});
