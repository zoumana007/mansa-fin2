/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { PaymentRequestService } from "../src/pay/payment-request.service.js";

const input = {
  operatorSessionId: "00000000-0000-4000-8000-000000000010",
  amount: "1000",
  currencyCode: "XOF",
  countryCode: "ML",
  idempotencyKey: "payment-request-key",
  correlationId: "correlation-001",
  expiresAt: "2026-08-22T13:00:00.000Z",
  acceptedMethods: ["MANSA_QR" as const],
  saleId: "sale-1",
};
const hash = createHash("sha256")
  .update(
    JSON.stringify([
      input.operatorSessionId,
      input.amount,
      input.currencyCode,
      input.countryCode,
      input.correlationId,
      input.expiresAt,
      ["MANSA_QR"],
      input.saleId,
      null,
      null,
    ]),
  )
  .digest("hex");
const existing = {
  id: "request-a",
  createdByUserId: "user-a",
  operatorSessionId: input.operatorSessionId,
  storeId: "store-a",
  requestHash: hash,
  amount: 1000n,
  status: "CREATED",
};
const activeSession = { id: input.operatorSessionId, storeId: "store-a" };

test("same owner replays PaymentRequest and changed hash conflicts", async () => {
  const service = new PaymentRequestService(
    {
      $transaction: (callback: (database: unknown) => Promise<unknown>) =>
        callback({ paymentRequest: { findUnique: () => Promise.resolve(existing) } }),
    } as never,
    { requireActiveSession: () => Promise.resolve(activeSession) } as never,
  );
  assert.equal((await service.create("org-a", "test", input, "user-a")).id, "request-a");
  await assert.rejects(
    service.create("org-a", "test", { ...input, amount: "1001" }, "user-a"),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("PaymentRequest replay and read are never exposed cross-user", async () => {
  const service = new PaymentRequestService(
    {
      paymentRequest: {
        findUnique: () => Promise.resolve(existing),
        findFirst: () => Promise.resolve(null),
      },
      $transaction: (callback: (database: unknown) => Promise<unknown>) =>
        callback({ paymentRequest: { findUnique: () => Promise.resolve(existing) } }),
    } as never,
    { requireActiveSession: () => Promise.resolve(activeSession) } as never,
  );
  await assert.rejects(
    service.create("org-a", "test", input, "user-b"),
    (error: unknown) => error instanceof NotFoundException,
  );
  await assert.rejects(
    service.getSelf("request-a", "org-a", "test", input.operatorSessionId, "user-b"),
    (error: unknown) => error instanceof NotFoundException,
  );
});

test("serialization conflict is retry-safe", async () => {
  const service = new PaymentRequestService(
    {
      paymentRequest: { findUnique: () => Promise.resolve(null) },
      $transaction: () =>
        Promise.reject(Object.assign(new Error("serialization"), { code: "P2034" })),
    } as never,
    { requireActiveSession: () => Promise.resolve(activeSession) } as never,
  );
  await assert.rejects(
    service.create("org-a", "test", input, "user-a"),
    (error: unknown) =>
      error instanceof ConflictException && error.message.includes("retry safely"),
  );
});

test("idempotent replay revalidates the session and correlation", async () => {
  const revoked = new NotFoundException("Operator session not found");
  const database = { paymentRequest: { findUnique: () => Promise.resolve(existing) } };
  const transaction = {
    $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const denied = new PaymentRequestService(
    transaction as never,
    { requireActiveSession: () => Promise.reject(revoked) } as never,
  );
  await assert.rejects(denied.create("org-a", "test", input, "user-a"), revoked);

  const active = new PaymentRequestService(
    transaction as never,
    { requireActiveSession: () => Promise.resolve(activeSession) } as never,
  );
  await assert.rejects(
    active.create("org-a", "test", { ...input, correlationId: "different-correlation" }, "user-a"),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("create derives legal entities and methods from the active operating context", async () => {
  let written: Record<string, unknown> | undefined;
  const session = {
    ...activeSession,
    registerId: "register-a",
    terminalBindingId: null,
    terminalBinding: null,
    expiresAt: new Date("2100-01-01T00:00:00.000Z"),
  };
  const database = {
    paymentRequest: {
      findUnique: () => Promise.resolve(null),
      create: ({ data }: { data: Record<string, unknown> }) => {
        written = data;
        return Promise.resolve({ id: "request-new", status: "CREATED", ...data });
      },
    },
    organization: { findFirst: () => Promise.resolve({ id: "org-a" }) },
    store: { findFirst: () => Promise.resolve({ id: "store-a", countryCode: "ML" }) },
    payOperatingContext: {
      findMany: () =>
        Promise.resolve([
          {
            id: "context-a",
            policyVersion: 3,
            allowedPaymentMethods: ["MANSA_QR"],
            mansaLegalEntityId: "mansa-legal-ml",
            merchantLegalEntityId: "merchant-legal-a",
            methodCapabilities: [
              {
                id: "capability-a",
                method: "MANSA_QR",
                countryReady: true,
                legalReady: true,
                complianceReady: true,
                riskReady: true,
                pricingReady: true,
                providerReady: true,
                requiredTerminalCapabilities: [],
                configurationReference: "pay-qr-ml",
                configurationVersion: 2,
                entitlements: [{ id: "entitlement-a", level: "PILOT", version: 1 }],
              },
            ],
            pricingRules: [
              {
                id: "pricing-a",
                method: "MANSA_QR",
                version: 1,
                fixedFeeAmount: 10n,
                variableFeeBps: 100,
                minimumFeeAmount: null,
                maximumFeeAmount: null,
                taxBps: 1000,
                mansaCommissionBps: 5000,
                merchantCommissionBps: 2500,
                partnerCommissionBps: 2500,
              },
            ],
          },
        ]),
    },
    payFoundationAudit: { create: () => Promise.resolve({}) },
  };
  const service = new PaymentRequestService(
    {
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { requireActiveSession: () => Promise.resolve(session) } as never,
  );
  const result = await service.create(
    "org-a",
    "test",
    { ...input, expiresAt: "2099-01-01T00:00:00.000Z" },
    "user-a",
  );
  assert.equal(result.amount, "1000");
  assert.ok(written);
  assert.equal(written.mansaLegalEntityId, "mansa-legal-ml");
  assert.equal(written.merchantLegalEntityId, "merchant-legal-a");
  assert.equal(written.operatingContextId, "context-a");
  assert.equal(written.operatingContextPolicyVersion, 3);
  assert.deepEqual(written.methodCapabilitySnapshot, [
    {
      id: "capability-a",
      method: "MANSA_QR",
      configurationReference: "pay-qr-ml",
      configurationVersion: 2,
    },
  ]);
  assert.deepEqual(written.pricingSnapshot, [
    {
      ruleId: "pricing-a",
      version: 1,
      method: "MANSA_QR",
      currencyCode: "XOF",
      feeAmount: "20",
      taxAmount: "2",
      totalFeeAmount: "22",
      commissions: { mansa: "10", merchant: "5", partner: "5" },
    },
  ]);
});

test("create fails closed when readiness or entitlement is missing", async () => {
  for (const entitlements of [[], [{ id: "one" }, { id: "duplicate" }]]) {
    const database = {
      paymentRequest: { findUnique: () => Promise.resolve(null) },
      organization: { findFirst: () => Promise.resolve({ id: "org-a" }) },
      store: { findFirst: () => Promise.resolve({ id: "store-a", countryCode: "ML" }) },
      payOperatingContext: {
        findMany: () =>
          Promise.resolve([
            {
              id: "context-a",
              allowedPaymentMethods: ["MANSA_QR"],
              methodCapabilities: [
                {
                  method: "MANSA_QR",
                  countryReady: true,
                  legalReady: true,
                  complianceReady: true,
                  riskReady: true,
                  pricingReady: true,
                  providerReady: true,
                  requiredTerminalCapabilities: [],
                  entitlements,
                },
              ],
            },
          ]),
      },
    };
    const service = new PaymentRequestService(
      {
        $transaction: (callback: (client: typeof database) => Promise<unknown>) =>
          callback(database),
      } as never,
      {
        requireActiveSession: () =>
          Promise.resolve({
            ...activeSession,
            registerId: "register-a",
            terminalBinding: null,
            expiresAt: new Date("2100-01-01"),
          }),
      } as never,
    );
    await assert.rejects(
      service.create(
        "org-a",
        "test",
        { ...input, expiresAt: "2099-01-01T00:00:00.000Z" },
        "user-a",
      ),
      (error: unknown) => error instanceof ConflictException,
    );
  }
});

test("create fails closed when the operating context is absent or ambiguous", async () => {
  for (const contexts of [[], [{ id: "a" }, { id: "b" }]]) {
    const database = {
      paymentRequest: { findUnique: () => Promise.resolve(null) },
      organization: { findFirst: () => Promise.resolve({ id: "org-a" }) },
      store: { findFirst: () => Promise.resolve({ id: "store-a", countryCode: "ML" }) },
      payOperatingContext: { findMany: () => Promise.resolve(contexts) },
    };
    const service = new PaymentRequestService(
      {
        $transaction: (callback: (client: typeof database) => Promise<unknown>) =>
          callback(database),
      } as never,
      {
        requireActiveSession: () =>
          Promise.resolve({
            ...activeSession,
            registerId: "register-a",
            terminalBinding: null,
            expiresAt: new Date("2100-01-01T00:00:00.000Z"),
          }),
      } as never,
    );
    await assert.rejects(
      service.create(
        "org-a",
        "test",
        { ...input, expiresAt: "2099-01-01T00:00:00.000Z" },
        "user-a",
      ),
      (error: unknown) => error instanceof NotFoundException,
    );
  }
});

test("UNKNOWN cannot be cancelled by an operator and concurrent cancel fails safely", async () => {
  for (const result of [
    {
      item: {
        ...existing,
        status: "UNKNOWN",
        version: 1,
        expiresAt: new Date("2099-01-01"),
        correlationId: "corr",
        storeId: "store-a",
      },
      count: 1,
    },
    {
      item: {
        ...existing,
        status: "CREATED",
        version: 1,
        expiresAt: new Date("2099-01-01"),
        correlationId: "corr",
        storeId: "store-a",
      },
      count: 0,
    },
  ]) {
    const database = {
      paymentRequest: {
        findFirst: () => Promise.resolve(result.item),
        updateMany: () => Promise.resolve({ count: result.count }),
      },
    };
    const service = new PaymentRequestService(
      {
        $transaction: (callback: (client: typeof database) => Promise<unknown>) =>
          callback(database),
      } as never,
      { requireActiveSession: () => Promise.resolve({ storeId: "store-a" }) } as never,
    );
    await assert.rejects(
      service.cancel(
        "request-a",
        "org-a",
        "test",
        input.operatorSessionId,
        "customer request",
        "user-a",
      ),
      (error: unknown) => error instanceof ConflictException,
    );
  }
});
