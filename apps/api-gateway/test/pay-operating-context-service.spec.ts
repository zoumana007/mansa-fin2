/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { PayOperatingContextService } from "../src/pay/pay-operating-context.service.js";

const input = {
  idempotencyKey: "context-request-a",
  countryCode: "ML",
  currencyCode: "XOF",
  mansaLegalEntityId: "mansa-ml",
  merchantLegalEntityId: "merchant-a",
  allowedPaymentMethods: ["MANSA_QR" as const],
  effectiveFrom: "2026-09-01T00:00:00.000Z",
};

test("operating context creation is tenant-scoped, versioned and idempotent", async () => {
  let createdData: Record<string, unknown> | undefined;
  const database = {
    organization: { findFirst: () => Promise.resolve({ id: "org-a" }) },
    payOperatingContext: {
      findFirst: ({ orderBy }: { orderBy?: unknown }) =>
        Promise.resolve(orderBy === undefined ? null : { policyVersion: 4 }),
      create: ({ data }: { data: Record<string, unknown> }) => {
        createdData = data;
        return Promise.resolve({ id: "context-a", ...data });
      },
    },
  };
  const service = new PayOperatingContextService({
    payOperatingContext: { findFirst: () => Promise.resolve(null) },
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  } as never);

  await service.create("org-a", "test", input, "maker-a");
  assert.ok(createdData);
  assert.equal(createdData.organizationId, "org-a");
  assert.equal(createdData.environment, "test");
  assert.equal(createdData.policyVersion, 5);
  assert.equal(createdData.createdByUserId, "maker-a");
  assert.equal(typeof createdData.requestHash, "string");
});

test("an idempotency key cannot be replayed with another payload", async () => {
  const service = new PayOperatingContextService({
    payOperatingContext: {
      findFirst: () => Promise.resolve({ id: "context-a", requestHash: "another-hash" }),
    },
  } as never);
  await assert.rejects(
    service.create("org-a", "test", input, "maker-a"),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("maker cannot approve or activate their own operating context", async () => {
  for (const status of ["IN_REVIEW", "APPROVED"] as const) {
    const database = {
      payOperatingContext: {
        findFirst: () => Promise.resolve({ id: "context-a", status, createdByUserId: "maker-a" }),
      },
    };
    const service = new PayOperatingContextService({
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never);
    const operation =
      status === "IN_REVIEW"
        ? service.approve("context-a", "org-a", "test", "reviewed", "maker-a")
        : service.activate("context-a", "org-a", "test", "activated", "maker-a");
    await assert.rejects(operation, (error: unknown) => error instanceof ConflictException);
  }
});

test("context transitions fail closed outside their tenant and environment", async () => {
  const database = { payOperatingContext: { findFirst: () => Promise.resolve(null) } };
  const service = new PayOperatingContextService({
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  } as never);
  await assert.rejects(
    service.submit("context-a", "other-org", "production", "review", "user-a"),
    (error: unknown) => error instanceof NotFoundException,
  );
});

test("transition persists the actor and mandatory audit reason", async () => {
  let updateData: unknown;
  const database = {
    payOperatingContext: {
      findFirst: () =>
        Promise.resolve({ id: "context-a", status: "DRAFT", createdByUserId: "maker-a" }),
      update: ({ data }: { data: unknown }) => {
        updateData = data;
        return Promise.resolve({ id: "context-a" });
      },
    },
  };
  const service = new PayOperatingContextService({
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  } as never);
  await service.submit("context-a", "org-a", "test", "ready for independent review", "maker-a");
  assert.deepEqual(updateData, {
    status: "IN_REVIEW",
    submittedByUserId: "maker-a",
    lastChangeReason: "ready for independent review",
  });
});

test("activation fails closed when a readiness gate or active entitlement is missing", async () => {
  const database = {
    payOperatingContext: {
      findFirst: () =>
        Promise.resolve({
          id: "context-a",
          status: "APPROVED",
          createdByUserId: "maker-a",
          allowedPaymentMethods: ["MANSA_QR"],
        }),
    },
    payMethodCapability: {
      findMany: () =>
        Promise.resolve([
          {
            method: "MANSA_QR",
            countryReady: true,
            legalReady: true,
            complianceReady: true,
            riskReady: true,
            pricingReady: true,
            providerReady: false,
            entitlements: [],
          },
        ]),
    },
  };
  const service = new PayOperatingContextService({
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  } as never);
  await assert.rejects(
    service.activate("context-a", "org-a", "test", "publish", "checker-a"),
    (error: unknown) => error instanceof ConflictException,
  );
});
