import assert from "node:assert/strict";
import test from "node:test";
import { RequestExpiryPolicyService } from "../src/transfer/request-expiry-policy.service.js";
import { TransferService } from "../src/transfer/transfer.service.js";
import { TransferController } from "../src/transfer/transfer.controller.js";
import {
  PERMISSION_SCOPE_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from "../src/security/access.decorators.js";

void test("the client policy endpoint exposes only product settings and requires self-read", async () => {
  const service = {
    readRequestExpiryPolicy: () =>
      Promise.resolve({
        requestDays: 10,
        shareDays: 30,
        reminderLimit: 3,
        reminderCooldownHours: 24,
        version: 3,
        updatedAt: new Date(),
      }),
  };
  const controller = new TransferController(service as never);
  const endpoint: unknown = Reflect.get(
    TransferController.prototype,
    "readClientRequestExpiryPolicy",
  );
  assert.equal(typeof endpoint, "function");
  if (typeof endpoint !== "function") assert.fail("Expected controller handler");
  assert.deepEqual(Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, endpoint), ["transfer.self.read"]);
  assert.equal(Reflect.getMetadata(PERMISSION_SCOPE_KEY, endpoint), "SELF");
  assert.deepEqual(await controller.readClientRequestExpiryPolicy(), {
    requestDays: 10,
    shareDays: 30,
    reminderLimit: 3,
    reminderCooldownHours: 24,
  });
});

void test("ordinary requests get a server deadline once; replay preserves it after a policy update", async () => {
  let requestDays = 10;
  let policyReads = 0;
  let saved: (Record<string, unknown> & { expiresAt: Date }) | null = null;
  const configuration = {
    read() {
      policyReads++;
      return Promise.resolve({ requestDays, shareDays: 30 });
    },
  };
  const db = {
    kycProfile: { findUnique: () => Promise.resolve({ status: "APPROVED", expiresAt: null }) },
    clientPaymentRequest: {
      create({ data }: { data: Record<string, unknown> & { expiresAt: Date } }) {
        saved = { ...data, id: "request", status: "ACTIVE" };
        return Promise.resolve(saved);
      },
    },
    clientPaymentRequestAudit: { create: () => Promise.resolve({}) },
  };
  const service = new TransferService(
    {
      clientPaymentRequest: { findUnique: () => Promise.resolve(saved) },
      $transaction: (use: (database: typeof db) => Promise<unknown>) => use(db),
    } as never,
    {} as never,
    undefined,
    undefined,
    configuration as never,
  );
  const before = Date.now();
  const input = {
    amount: "500",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    idempotencyKey: "expiry-test-key",
  };
  const original = await service.createClientPaymentRequest(input, "owner");
  assert.ok(original.expiresAt.getTime() >= before + 10 * 86_400_000);
  assert.ok(original.expiresAt.getTime() <= Date.now() + 10 * 86_400_000);
  requestDays = 3;
  const replay = await service.createClientPaymentRequest(input, "owner");
  assert.deepEqual(replay.expiresAt, original.expiresAt);
  assert.equal(policyReads, 1);
});

void test("only the current version changes both defaults and records the reason and prior values", async () => {
  const updatedAt = new Date();
  const audit: unknown[] = [];
  let policy = {
    id: "default",
    requestDays: 7,
    shareDays: 30,
    reminderLimit: 3,
    reminderCooldownHours: 24,
    version: 1,
    updatedAt,
  };
  const database = {
    clientRequestExpiryPolicy: {
      findUnique: () => Promise.resolve(policy),
      updateManyAndReturn({
        where,
        data,
      }: {
        where: { id: string; version: number };
        data: {
          requestDays: number;
          shareDays: number;
          reminderLimit: number;
          reminderCooldownHours: number;
        };
      }) {
        assert.deepEqual(where, { id: "default", version: policy.version });
        policy = {
          ...policy,
          requestDays: data.requestDays,
          shareDays: data.shareDays,
          reminderLimit: data.reminderLimit,
          reminderCooldownHours: data.reminderCooldownHours,
          version: policy.version + 1,
        };
        return Promise.resolve([policy]);
      },
    },
    accessAudit: {
      create: (event: unknown) => {
        audit.push(event);
        return Promise.resolve({});
      },
    },
  };
  const service = new RequestExpiryPolicyService({
    ...database,
    $transaction: (use: (db: typeof database) => Promise<unknown>) => use(database),
  } as never);
  assert.deepEqual(await service.read(), {
    requestDays: 7,
    shareDays: 30,
    reminderLimit: 3,
    reminderCooldownHours: 24,
    version: 1,
    updatedAt,
  });
  const input = {
    requestDays: 10,
    shareDays: 20,
    reminderLimit: 0,
    reminderCooldownHours: 48,
    version: 1,
    reason: "  Ajustement validé  ",
  };
  assert.throws(() => service.update({ ...input, shareDays: 91 }, "operator"), /Invalid/u);
  assert.throws(() => service.update({ ...input, reminderLimit: 11 }, "operator"), /Invalid/u);
  await service.update(input, "operator");
  await assert.rejects(service.update(input, "operator"), /changed/u);
  assert.deepEqual(audit, [
    {
      data: {
        actorUserId: "operator",
        action: "transfer.request-expiry.update",
        targetType: "client_request_expiry_policy",
        targetId: "default",
        reason: "Ajustement validé",
        previousValue: {
          requestDays: 7,
          shareDays: 30,
          reminderLimit: 3,
          reminderCooldownHours: 24,
          version: 1,
        },
        newValue: {
          requestDays: 10,
          shareDays: 20,
          reminderLimit: 0,
          reminderCooldownHours: 48,
          version: 2,
        },
      },
    },
  ]);
});
