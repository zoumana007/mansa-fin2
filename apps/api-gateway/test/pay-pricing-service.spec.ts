/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { PayPricingService } from "../src/pay/pay-pricing.service.js";

const input = {
  idempotencyKey: "pricing-request-1",
  method: "MANSA_QR" as const,
  fixedFeeAmount: "10",
  variableFeeBps: 100,
  taxBps: 1000,
  mansaCommissionBps: 5000,
  merchantCommissionBps: 2500,
  partnerCommissionBps: 2500,
  effectiveFrom: "2090-01-01T00:00:00.000Z",
  reason: "Initial pilot pricing",
};

test("pricing rule creation is versioned, bounded and tenant-idempotent", async () => {
  let written: Record<string, unknown> | undefined;
  const database = {
    payOperatingContext: {
      findFirst: () =>
        Promise.resolve({
          id: "context-a",
          status: "APPROVED",
          allowedPaymentMethods: ["MANSA_QR"],
        }),
    },
    payPricingRule: {
      findFirst: () => Promise.resolve({ version: 2 }),
      create: ({ data }: { data: Record<string, unknown> }) => {
        written = data;
        return Promise.resolve(data);
      },
    },
    payFoundationAudit: { create: () => Promise.resolve({}) },
  };
  const prisma = {
    payPricingRule: { findFirst: () => Promise.resolve(null) },
    $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const service = new PayPricingService(prisma as never);
  await service.create("context-a", "org-a", "test", input, "maker-a");
  assert.ok(written);
  assert.equal(written.version, 3);
  assert.equal(written.fixedFeeAmount, 10n);
  assert.equal(written.createdByUserId, "maker-a");

  await assert.rejects(
    service.create(
      "context-a",
      "org-a",
      "test",
      { ...input, partnerCommissionBps: 5001 },
      "maker-a",
    ),
    ConflictException,
  );
});

test("pricing activation enforces maker-checker and rejects overlapping active rules", async () => {
  const rule = {
    id: "rule-a",
    organizationId: "org-a",
    environment: "test",
    operatingContextId: "context-a",
    method: "MANSA_QR",
    status: "APPROVED",
    version: 1,
    createdByUserId: "maker-a",
    effectiveFrom: new Date("2090-01-01T00:00:00.000Z"),
    effectiveTo: null,
  };
  const database = {
    payPricingRule: {
      findFirst: ({ where }: { where: { id?: string } }) =>
        Promise.resolve(where.id === rule.id ? rule : { id: "overlap" }),
      update: () => Promise.resolve(rule),
    },
    payFoundationAudit: { create: () => Promise.resolve({}) },
  };
  const service = new PayPricingService({
    $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  } as never);
  await assert.rejects(
    service.activate(rule.id, "org-a", "test", "Publish", "maker-a"),
    ConflictException,
  );
  await assert.rejects(
    service.activate(rule.id, "org-a", "test", "Publish", "checker-a"),
    ConflictException,
  );
});
