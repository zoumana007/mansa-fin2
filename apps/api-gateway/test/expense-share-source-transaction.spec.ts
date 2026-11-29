import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";

import { TransferService } from "../src/transfer/transfer.service.js";

const input = {
  sourceTransactionId: "00000000-0000-4000-8000-000000000001",
  totalAmount: "1200",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  participants: [{ participantRef: "guest", amount: "1200" }],
};

void test("an expense share is bound to an owned posted debit with the same amount and currency", async () => {
  const created: unknown[] = [];
  const database = {
    ledgerEntry: {
      findFirst: () => Promise.resolve({ amount: 1200n, currencyCode: "XOF", fractionalAtoms: 0 }),
    },
    expenseShare: {
      findFirst: () => Promise.resolve(null),
      create: ({ data }: { data: unknown }) => {
        created.push(data);
        return Promise.resolve({ id: "share-id", participants: [] });
      },
      findUniqueOrThrow: () => Promise.resolve({ id: "share-id", participants: [] }),
    },
    userProfile: { findFirst: () => Promise.resolve(null) },
  };
  const service = new TransferService(
    {
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
      expenseShare: database.expenseShare,
    } as never,
    {} as never,
  );

  await service.createExpenseShare(input, "user-id");

  assert.deepEqual(
    created.map((data) => {
      const value = data as {
        creatorUserId: string;
        sourceTransactionId: string;
        totalAmount: bigint;
        currencyCode: string;
      };
      return {
        creatorUserId: value.creatorUserId,
        sourceTransactionId: value.sourceTransactionId,
        totalAmount: value.totalAmount,
        currencyCode: value.currencyCode,
      };
    }),
    [
      {
        creatorUserId: "user-id",
        sourceTransactionId: input.sourceTransactionId,
        totalAmount: 1200n,
        currencyCode: "XOF",
      },
    ],
  );
});

void test("an expense share rejects an amount mismatch and a duplicate source transaction", async () => {
  const mismatchDatabase = {
    ledgerEntry: {
      findFirst: () => Promise.resolve({ amount: 1201n, currencyCode: "XOF", fractionalAtoms: 0 }),
    },
    expenseShare: { findFirst: () => Promise.resolve(null) },
  };
  const mismatch = new TransferService(
    {
      $transaction: (operation: (client: typeof mismatchDatabase) => Promise<unknown>) =>
        operation(mismatchDatabase),
    } as never,
    {} as never,
  );
  await assert.rejects(
    mismatch.createExpenseShare(input, "user-id"),
    (error: unknown) => error instanceof BadRequestException,
  );

  const duplicateDatabase = {
    ledgerEntry: {
      findFirst: () => Promise.resolve({ amount: 1200n, currencyCode: "XOF", fractionalAtoms: 0 }),
    },
    expenseShare: { findFirst: () => Promise.resolve({ id: "existing-share" }) },
  };
  const duplicate = new TransferService(
    {
      $transaction: (operation: (client: typeof duplicateDatabase) => Promise<unknown>) =>
        operation(duplicateDatabase),
    } as never,
    {} as never,
  );
  await assert.rejects(
    duplicate.createExpenseShare(input, "user-id"),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("an expense share rejects the same participant twice before any database write", async () => {
  const service = new TransferService({} as never, {} as never);

  await assert.rejects(
    service.createExpenseShare(
      {
        ...input,
        participants: [
          { participantRef: "amina", amount: "600" },
          { participantRef: "AMINA", amount: "600" },
        ],
      },
      "user-id",
    ),
    (error: unknown) => error instanceof BadRequestException,
  );
});

void test("an expense share keeps the creator's residual outside participant requests", async () => {
  const database = {
    ledgerEntry: {
      findFirst: () => Promise.resolve({ amount: 1200n, currencyCode: "XOF", fractionalAtoms: 0 }),
    },
    expenseShare: { findFirst: () => Promise.resolve(null) },
    userProfile: { findFirst: () => Promise.resolve({ userId: "user-id" }) },
  };
  const service = new TransferService(
    {
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never,
    {} as never,
  );

  await assert.rejects(
    service.createExpenseShare(
      { ...input, participants: [{ participantRef: "me", amount: "1200" }] },
      "user-id",
    ),
    (error: unknown) => error instanceof BadRequestException,
  );
});

void test("a fractional source is rejected instead of sharing its truncated amount", async () => {
  const database = {
    ledgerEntry: {
      findFirst: () => Promise.resolve({ amount: 1200n, currencyCode: "XOF", fractionalAtoms: 1 }),
    },
  };
  const service = new TransferService(
    {
      $transaction: (operation: (client: typeof database) => Promise<unknown>) =>
        operation(database),
    } as never,
    {} as never,
  );
  await assert.rejects(service.createExpenseShare(input, "user-id"), /without rounding/);
});
