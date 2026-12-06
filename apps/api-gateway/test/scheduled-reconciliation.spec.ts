import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { ConflictException } from "@nestjs/common";
import { validateSync } from "class-validator";
import { CreateMansaTransferDto } from "../src/transfer/dto/transfer.dto.js";
import { TransferService } from "../src/transfer/transfer.service.js";

const occurrenceId = "11111111-1111-4111-8111-111111111111";
const scheduledAt = new Date("2025-01-31T09:00:00Z");
const completedAt = new Date("2025-01-31T09:01:00Z");
const key = `scheduled:schedule:${scheduledAt.toISOString()}`;

function fixture(
  variant: "valid" | "missing" | "reversed" | "mismatch" | "changed",
  historical = false,
) {
  const schedule = {
    id: "schedule",
    ownerUserId: "owner",
    status: "PAUSED",
    environment: "sandbox",
    amount: 500n,
    currencyCode: "XOF",
    countryCode: "ML",
    senderWalletId: "wallet",
    recipientHandle: "ami",
    message: null,
    frequency: "MONTHLY",
    completedOccurrences: 0,
    intervalDays: null,
    maxOccurrences: null,
    endsAt: null,
    nextExecutionAt: historical ? new Date("2025-03-03T09:00:00Z") : scheduledAt,
  };
  const requestHash = createHash("sha256")
    .update(JSON.stringify(["wallet", "ami", "500", "XOF", "ML", "sandbox", undefined, undefined]))
    .digest("hex");
  const proof = {
    id: "transfer",
    publicReference: "trf_original",
    status: "COMPLETED",
    completedAt,
    requestHash,
    payment: {
      id: "payment",
      publicReference: "pay_original",
      status: "COMPLETED",
      completedAt,
      idempotencyKey: `transfer:${key}`,
      amount: variant === "mismatch" ? 501n : 500n,
      payerWalletId: "wallet",
      initiatedByUserId: "owner",
      environment: "sandbox",
      currencyCode: "XOF",
      countryCode: "ML",
      ledgerTransaction: {
        type: "INTERNAL_PAYMENT",
        status: variant === "reversed" ? "REVERSED" : "POSTED",
        postedAt: completedAt,
        correlationId: "payment",
        businessReference: "pay_original",
        idempotencyKey: `payment:transfer:${key}`,
        environment: "sandbox",
        currencyCode: "XOF",
        countryCode: "ML",
      },
    },
  };
  let finalization: unknown;
  const audit: unknown[] = [];
  const database = {
    scheduledTransferRun: {
      findUnique: () =>
        Promise.resolve({
          id: occurrenceId,
          status: finalization === undefined ? "FAILED" : "COMPLETED",
          transferId: null,
          scheduledAt,
          createdAt: scheduledAt,
          updatedAt: completedAt,
          scheduledTransfer: { ...schedule },
        }),
      findFirst: () => Promise.resolve(null),
      updateMany: ({ data }: { data: unknown }) => {
        finalization = data;
        return Promise.resolve({ count: 1 });
      },
    },
    scheduledTransfer: {
      updateMany: ({ where }: { where: { status: string; nextExecutionAt: Date } }) => {
        assert.equal(where.status, "PAUSED");
        return Promise.resolve({
          count:
            variant !== "changed" &&
            where.nextExecutionAt.getTime() === schedule.nextExecutionAt.getTime()
              ? 1
              : 0,
        });
      },
      update: ({
        data,
      }: {
        data: { nextExecutionAt: Date; completedOccurrences: { increment: number } };
      }) => {
        schedule.nextExecutionAt = data.nextExecutionAt;
        schedule.completedOccurrences += data.completedOccurrences.increment;
        return Promise.resolve(schedule);
      },
    },
    transfer: {
      findUnique: ({ where }: { where: unknown }) => {
        assert.deepEqual(where, {
          environment_initiatedByUserId_idempotencyKey: {
            environment: "sandbox",
            initiatedByUserId: "owner",
            idempotencyKey: key,
          },
        });
        return Promise.resolve(variant === "missing" ? null : proof);
      },
    },
    accessAudit: {
      create: ({ data }: { data: unknown }) => {
        audit.push(data);
        return Promise.resolve();
      },
    },
  };
  const service = new TransferService(
    {
      $transaction: <T>(callback: (db: typeof database) => Promise<T>) => callback(database),
    } as never,
    {} as never,
  );
  return {
    schedule,
    audit,
    run: () => service.reconcileScheduledRun(occurrenceId, "Incident vérifié", "operator"),
    finalized: () => finalization,
  };
}

void test("a posted debit whose response was lost is linked exactly once, without reactivating the schedule", async () => {
  const test = fixture("valid");
  assert.deepEqual(await test.run(), {
    status: "CONFIRMED",
    transferReference: "trf_original",
    postedAt: completedAt,
  });
  assert.deepEqual(test.finalized(), {
    status: "COMPLETED",
    completedAt,
    transferId: "transfer",
    failureCode: null,
    failureMessage: null,
  });
  assert.equal(test.schedule.status, "PAUSED");
  assert.equal(test.schedule.nextExecutionAt.toISOString(), "2025-02-28T09:00:00.000Z");
  assert.equal(test.schedule.completedOccurrences, 1);
  await assert.rejects(test.run(), ConflictException);
  assert.equal(test.audit.length, 1);
});

void test("missing, reversed or mismatched evidence is audited without marking a debit confirmed", async () => {
  for (const variant of ["missing", "reversed", "mismatch"] as const) {
    const test = fixture(variant);
    assert.deepEqual(await test.run(), {
      status: "UNRESOLVED",
      transferReference: null,
      postedAt: null,
    });
    assert.equal(test.finalized(), undefined);
    assert.equal(test.schedule.completedOccurrences, 0);
    assert.equal(test.audit.length, 1);
  }
});

void test("a stale reconciliation cannot update the occurrence", async () => {
  const test = fixture("changed");
  await assert.rejects(test.run(), ConflictException);
  assert.equal(test.finalized(), undefined);
  assert.equal(test.audit.length, 0);
});

void test("a historical proof fixes the run without touching the current schedule or its counters", async () => {
  const test = fixture("valid", true);
  const before = { ...test.schedule };
  assert.equal((await test.run()).status, "CONFIRMED");
  assert.deepEqual(test.schedule, before);
  assert.ok(test.finalized());
  await assert.rejects(test.run(), ConflictException);
  assert.equal(test.audit.length, 1);
});

void test("historical runs without proof stay unresolved and future runs are not eligible", async () => {
  const historical = fixture("missing", true);
  assert.equal((await historical.run()).status, "UNRESOLVED");
  assert.equal(historical.finalized(), undefined);
  const future = fixture("valid");
  future.schedule.nextExecutionAt = new Date("2025-01-30T09:00:00Z");
  await assert.rejects(future.run(), ConflictException);
  assert.equal(future.finalized(), undefined);
  assert.equal(future.audit.length, 0);
});

void test("the public transfer DTO does not allow caller-chosen scheduled debit keys", () => {
  const command = Object.assign(new CreateMansaTransferDto(), { idempotencyKey: key });
  assert.ok(validateSync(command).some(({ property }) => property === "idempotencyKey"));
  command.idempotencyKey = "normal-transfer";
  assert.ok(!validateSync(command).some(({ property }) => property === "idempotencyKey"));
});
