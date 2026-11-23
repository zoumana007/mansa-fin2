import assert from "node:assert/strict";
import test from "node:test";

import { parseKycRuntime } from "../src/api/kyc.js";
import { uploadManualKycDocument } from "../src/services/manual-kyc-upload.js";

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

void test("Manual upload resolves an uncertain transfer through server verification and removes the picker copy", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const bytes = new Uint8Array([37, 80, 68, 70, 45]);
  let disposed = false;
  let apiCalls = 0;
  await uploadManualKycDocument(
    {
      apiBaseUrl: "https://api.mansa.test",
      payerWalletId: "wallet",
      accessToken: "private",
    },
    "PASSPORT",
    {
      name: "private-photo.pdf",
      contentType: "application/pdf",
      byteSize: bytes.byteLength,
      read: () => Promise.resolve(bytes),
      dispose: () => {
        disposed = true;
        return Promise.resolve();
      },
    },
    {
      current: () => true,
      digest: () => Promise.resolve("a".repeat(64)),
      api: (_url, init) => {
        assert.equal(new Headers(init?.headers).get("authorization"), "Bearer private");
        assert.ok(typeof init?.body === "string");
        assert.doesNotMatch(init.body, /private-photo/);
        apiCalls++;
        return Promise.resolve(
          new Response(
            JSON.stringify(
              apiCalls === 1
                ? {
                    documentId: id,
                    status: "PENDING_UPLOAD",
                    uploadUrl: "https://storage.mansa.test/upload",
                    expiresAt: new Date(Date.now() + 60_000).toISOString(),
                    headers: {
                      "Content-Type": "application/pdf",
                      "x-amz-checksum-sha256": "a".repeat(43) + "=",
                      "x-amz-server-side-encryption": "AES256",
                      "If-None-Match": "*",
                    },
                  }
                : { id, status: "CAPTURED" },
            ),
          ),
        );
      },
      upload: (_url, init) => {
        assert.equal(new Headers(init?.headers).has("authorization"), false);
        assert.equal(init?.credentials, "omit");
        return Promise.reject(new Error("Upload acknowledgment lost"));
      },
    },
  );
  assert.equal(apiCalls, 2);
  assert.equal(disposed, true);
});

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
