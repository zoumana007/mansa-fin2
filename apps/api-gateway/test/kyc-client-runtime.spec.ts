import assert from "node:assert/strict";
import test from "node:test";

import { KycService } from "../src/kyc/kyc.service.js";
import { KycController } from "../src/kyc/kyc.controller.js";
import { readFile } from "node:fs/promises";

const reviewProfile = {
  id: "profile-a",
  countryCode: "ML",
  level: "NONE",
  requestedLevel: "LEVEL_1",
  status: "IN_PROGRESS",
  decisionReason: null,
  submittedAt: null,
  reviewedAt: null,
  expiresAt: null,
};

void test("Configured encrypted storage enables a manual action independently of provider capture", async () => {
  const service = new KycService(
    {
      kycProfile: { findUnique: () => Promise.resolve(reviewProfile) },
    } as never,
    { secureUploadsConfigured: true } as never,
  );
  const runtime = await service.getClientRuntime("client-a");
  assert.equal(runtime.manualUploadAvailable, true);
  assert.equal(runtime.providerCaptureAvailable, false);
  assert.ok(runtime.allowedActions.includes("UPLOAD_DOCUMENTS"));
});

void test("Manual review requires identity evidence; an abandoned upload does not block a valid passport", async () => {
  let kinds = [
    { kind: "IDENTITY_FRONT", status: "CAPTURED" },
    { kind: "PASSPORT", status: "PENDING_UPLOAD" },
  ];
  const tx = {
    kycProfile: {
      findUnique: () => Promise.resolve({ ...reviewProfile, documents: kinds }),
      update: () => Promise.resolve({ ...reviewProfile, status: "MANUAL_REVIEW" }),
    },
    kycDocument: { updateMany: () => Promise.resolve({ count: 1 }) },
    kycAudit: { create: () => Promise.resolve({}) },
  };
  const service = new KycService(
    { $transaction: (run: (db: typeof tx) => Promise<unknown>) => run(tx) } as never,
    { secureUploadsConfigured: true } as never,
  );
  await assert.rejects(service.submitDocuments("client-a"), /passport or both sides/);
  kinds = [
    { kind: "PASSPORT", status: "CAPTURED" },
    { kind: "IDENTITY_BACK", status: "PENDING_UPLOAD" },
  ];
  assert.equal((await service.submitDocuments("client-a")).status, "MANUAL_REVIEW");
});

void test("Control downloads are protected by MFA and review permissions", async () => {
  assert.equal(typeof KycController, "function");
  const source = await readFile(new URL("../src/kyc/kyc.controller.ts", import.meta.url), "utf8");
  assert.match(
    source,
    /@Get\(":profileId\/documents\/:id\/file"\)[\s\S]*?@RequireMfa\(\)[\s\S]*?@RequirePermissions\(KYC_PERMISSIONS\.review\)[\s\S]*?readReviewDocument/,
  );
});

void test("A review download reads verified bytes only for the selected profile and records the access", async () => {
  const bytes = Buffer.from("%PDF-1.7");
  let audited: unknown;
  const service = new KycService(
    {
      kycDocument: {
        findFirst: (input: { where: unknown }) => {
          assert.deepEqual(input.where, {
            id: "doc-a",
            profileId: "profile-a",
            status: { in: ["SUBMITTED", "UNDER_REVIEW", "ACCEPTED", "REJECTED"] },
          });
          return Promise.resolve({
            storageKey: "private",
            byteSize: BigInt(bytes.length),
            contentType: "application/pdf",
            contentHash: "a".repeat(64),
          });
        },
      },
      kycDocumentAudit: {
        create: (input: unknown) => {
          audited = input;
          return Promise.resolve({});
        },
      },
    } as never,
    {
      secureUploadsConfigured: true,
      readVerifiedObject: (key: string) => {
        assert.equal(key, "private");
        return Promise.resolve(bytes);
      },
    } as never,
  );
  assert.deepEqual(await service.readReviewDocument("profile-a", "doc-a", "reviewer-a"), {
    bytes,
    contentType: "application/pdf",
  });
  assert.deepEqual(audited, {
    data: {
      documentId: "doc-a",
      actorUserId: "reviewer-a",
      action: "kyc.document.opened_for_review",
    },
  });
});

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
