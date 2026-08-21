/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";

import { LedgerService } from "../src/ledger/ledger.service.js";
import { PaymentService } from "../src/payment/payment.service.js";
import { TransferService } from "../src/transfer/transfer.service.js";

const paymentInput = {
  payerWalletId: "00000000-0000-4000-8000-000000000001",
  payeeWalletId: "00000000-0000-4000-8000-000000000002",
  amount: "1000",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  idempotencyKey: "same-owner-key",
  description: "Test owner scope",
};

const paymentHash = createHash("sha256")
  .update(
    JSON.stringify([
      paymentInput.payerWalletId,
      paymentInput.payeeWalletId,
      paymentInput.amount,
      paymentInput.currencyCode,
      paymentInput.countryCode,
      paymentInput.environment,
      paymentInput.description,
    ]),
  )
  .digest("hex");

test("two payment owners may reuse the same environment and idempotency key", async () => {
  const selectors: unknown[] = [];
  const prisma = {
    payment: {
      findUnique: ({ where }: { where: unknown }) => {
        selectors.push(where);
        const selector = where as {
          environment_initiatedByUserId_idempotencyKey: { initiatedByUserId: string };
        };
        const owner = selector.environment_initiatedByUserId_idempotencyKey.initiatedByUserId;
        return Promise.resolve({
          id: `payment-${owner}`,
          requestHash: paymentHash,
          amount: 1_000n,
          feeAmount: 0n,
          initiatedByUserId: owner,
        });
      },
    },
  };
  const service = new PaymentService(prisma as never, {} as never, {} as never, {} as never);

  const first = await service.createInternal(paymentInput, "user-a");
  const second = await service.createInternal(paymentInput, "user-b");

  assert.equal(first.id, "payment-user-a");
  assert.equal(second.id, "payment-user-b");
  assert.deepEqual(selectors, [
    {
      environment_initiatedByUserId_idempotencyKey: {
        environment: "test",
        initiatedByUserId: "user-a",
        idempotencyKey: "same-owner-key",
      },
    },
    {
      environment_initiatedByUserId_idempotencyKey: {
        environment: "test",
        initiatedByUserId: "user-b",
        idempotencyKey: "same-owner-key",
      },
    },
  ]);
});

test("same payment owner replays the same request and rejects a changed payload", async () => {
  const prisma = {
    payment: {
      findUnique: () =>
        Promise.resolve({
          id: "payment-user-a",
          requestHash: paymentHash,
          amount: 1_000n,
          feeAmount: 0n,
          initiatedByUserId: "user-a",
        }),
    },
  };
  const service = new PaymentService(prisma as never, {} as never, {} as never, {} as never);

  assert.equal((await service.createInternal(paymentInput, "user-a")).id, "payment-user-a");
  await assert.rejects(
    service.createInternal({ ...paymentInput, amount: "1001" }, "user-a"),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("Transfer and Ledger selectors include their authenticated owner", async () => {
  const transferSelectors: unknown[] = [];
  const ledgerSelectors: unknown[] = [];
  const transfer = new TransferService(
    {
      transfer: {
        findUnique: ({ where }: { where: unknown }) => {
          transferSelectors.push(where);
          return Promise.resolve(null);
        },
      },
    } as never,
    {} as never,
  );
  const ledger = new LedgerService({
    ledgerTransaction: {
      findUnique: ({ where }: { where: unknown }) => {
        ledgerSelectors.push(where);
        return Promise.resolve(null);
      },
    },
  } as never);

  interface TransferIdempotenceProbe {
    findIdempotent(environment: string, actor: string, key: string): Promise<unknown>;
  }
  interface LedgerIdempotenceProbe {
    findIdempotent(environment: string, actor: string, key: string): Promise<unknown>;
  }
  await (transfer as unknown as TransferIdempotenceProbe).findIdempotent(
    "test",
    "user-a",
    "shared-key",
  );
  await (ledger as unknown as LedgerIdempotenceProbe).findIdempotent(
    "test",
    "user-a",
    "shared-key",
  );

  assert.deepEqual(transferSelectors, [
    {
      environment_initiatedByUserId_idempotencyKey: {
        environment: "test",
        initiatedByUserId: "user-a",
        idempotencyKey: "shared-key",
      },
    },
  ]);
  assert.deepEqual(ledgerSelectors, [
    {
      environment_createdByUserId_idempotencyKey: {
        environment: "test",
        createdByUserId: "user-a",
        idempotencyKey: "shared-key",
      },
    },
  ]);
});

test("Ledger maps a PostgreSQL serialization conflict to a retry-safe conflict", async () => {
  const service = new LedgerService({
    ledgerTransaction: { findUnique: () => Promise.resolve(null) },
    $transaction: () =>
      Promise.reject(Object.assign(new Error("serialization conflict"), { code: "P2034" })),
  } as never);

  await assert.rejects(
    service.postTransaction(
      {
        journalCode: "GENERAL",
        type: "TEST",
        idempotencyKey: "ledger-retry-key",
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        description: "Serialization test",
        source: "test",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: "00000000-0000-4000-8000-000000000001",
            direction: "DEBIT",
            amount: "1000",
            label: "Debit",
          },
          {
            accountId: "00000000-0000-4000-8000-000000000002",
            direction: "CREDIT",
            amount: "1000",
            label: "Credit",
          },
        ],
      },
      "user-a",
    ),
    (error: unknown) =>
      error instanceof ConflictException && error.message.includes("retry safely"),
  );
});
