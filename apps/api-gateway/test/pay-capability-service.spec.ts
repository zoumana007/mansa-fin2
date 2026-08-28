/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";
import { PayCapabilityService } from "../src/pay/pay-capability.service.js";

const capabilityInput = {
  method: "MANSA_QR" as const,
  enabled: true,
  countryReady: true,
  legalReady: true,
  complianceReady: true,
  riskReady: true,
  pricingReady: true,
  providerReady: true,
  requiresTerminal: false,
  requiredTerminalCapabilities: [],
  qrSchemeReference: "mansa-qr-ml",
  configurationReference: "pay-qr-ml",
  configurationVersion: 1,
  reason: "Mali pilot readiness approved",
};

test("capabilities can only configure an allowed method on a draft context", async () => {
  for (const context of [
    { id: "context-a", status: "APPROVED", allowedPaymentMethods: ["MANSA_QR"] },
    { id: "context-a", status: "DRAFT", allowedPaymentMethods: ["MOBILE_MONEY"] },
  ]) {
    const database = { payOperatingContext: { findFirst: () => Promise.resolve(context) } };
    const service = new PayCapabilityService({
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never);
    await assert.rejects(
      service.configureCapability("context-a", "org-a", "test", capabilityInput, "user-a"),
      (error: unknown) => error instanceof ConflictException,
    );
  }
});

test("capability configuration and its reason are audited atomically", async () => {
  let auditData: unknown;
  const database = {
    payOperatingContext: {
      findFirst: () =>
        Promise.resolve({ id: "context-a", status: "DRAFT", allowedPaymentMethods: ["MANSA_QR"] }),
    },
    payMethodCapability: {
      findUnique: () => Promise.resolve(null),
      upsert: () =>
        Promise.resolve({
          id: "capability-a",
          method: "MANSA_QR",
          enabled: true,
          configurationReference: "pay-qr-ml",
          configurationVersion: 1,
        }),
    },
    payFoundationAudit: {
      create: ({ data }: { data: unknown }) => {
        auditData = data;
        return Promise.resolve({});
      },
    },
  };
  const service = new PayCapabilityService({
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  } as never);
  await service.configureCapability("context-a", "org-a", "test", capabilityInput, "user-a");
  assert.deepEqual(auditData, {
    organizationId: "org-a",
    environment: "test",
    actorUserId: "user-a",
    action: "pay.method_capability.configure",
    targetType: "PayMethodCapability",
    targetId: "capability-a",
    newValue: {
      method: "MANSA_QR",
      enabled: true,
      configurationReference: "pay-qr-ml",
      configurationVersion: 1,
    },
    reason: "Mali pilot readiness approved",
  });
});

test("entitlement maker cannot approve or activate their own grant", async () => {
  for (const status of ["DRAFT", "APPROVED"] as const) {
    const database = {
      payOrganizationEntitlement: {
        findFirst: () =>
          Promise.resolve({ id: "entitlement-a", status, createdByUserId: "maker-a" }),
      },
    };
    const service = new PayCapabilityService({
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never);
    const result =
      status === "DRAFT"
        ? service.approveEntitlement("entitlement-a", "org-a", "test", "review", "maker-a")
        : service.activateEntitlement("entitlement-a", "org-a", "test", "activate", "maker-a");
    await assert.rejects(result, (error: unknown) => error instanceof ConflictException);
  }
});

test("entitlement creation is versioned and scopes idempotency to its organization", async () => {
  let created: Record<string, unknown> | undefined;
  const database = {
    payMethodCapability: {
      findFirst: () =>
        Promise.resolve({ id: "capability-a", operatingContext: { status: "DRAFT" } }),
    },
    payOrganizationEntitlement: {
      findFirst: () => Promise.resolve({ version: 2 }),
      create: ({ data }: { data: Record<string, unknown> }) => {
        created = data;
        return Promise.resolve(data);
      },
    },
  };
  const service = new PayCapabilityService({
    payOrganizationEntitlement: { findFirst: () => Promise.resolve(null) },
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  } as never);
  await service.createEntitlement(
    "capability-a",
    "org-a",
    "test",
    {
      idempotencyKey: "entitlement-request-a",
      level: "PILOT",
      validFrom: "2026-09-01T00:00:00.000Z",
      reason: "Controlled pilot",
    },
    "maker-a",
  );
  assert.ok(created);
  assert.equal(created.version, 3);
  assert.equal(created.organizationId, "org-a");
  assert.equal(created.idempotencyKey, "entitlement-request-a");
  assert.equal(typeof created.requestHash, "string");
});
