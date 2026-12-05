import assert from "node:assert/strict";
import test from "node:test";
import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from "@nestjs/common";

import { TransferService } from "../src/transfer/transfer.service.js";

void test("exact-share tracking requires ownership and a valid reference", async () => {
  const publicReference = `exp_${"1".repeat(32)}`;
  const tracked = { publicReference, participants: [] };
  let queries = 0;
  const service = new TransferService(
    {
      expenseShare: {
        findFirst(input: { where: { publicReference: string; creatorUserId: string } }) {
          queries++;
          assert.equal(input.where.publicReference, publicReference);
          return Promise.resolve(input.where.creatorUserId === "owner" ? tracked : null);
        },
      },
    } as never,
    {} as never,
  );
  await assert.rejects(service.findOwnedExpenseShare("invalid", "owner"), /not found/u);
  assert.equal(queries, 0);
  await assert.rejects(service.findOwnedExpenseShare(publicReference, "member"), /not found/u);
  assert.deepEqual(await service.findOwnedExpenseShare(publicReference, "owner"), tracked);
});
import { PaymentConversationService } from "../src/payment-conversation/payment-conversation.service.js";

const input = {
  sourceTransactionId: "00000000-0000-4000-8000-000000000001",
  totalAmount: "1200",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  participants: [{ participantRef: "guest", amount: "1200" }],
};
const configuredExpiry = { read: () => Promise.resolve({ shareDays: 12 }) } as never;

void test("a named group accepts only an unambiguous member before writing the share", async () => {
  let matches: { userId: string }[] = [];
  let writes = 0;
  const database = {
    expenseGroup: {
      findFirst: () =>
        Promise.resolve({
          id: "group",
          countryCode: "ML",
          environment: "test",
          memberships: [{ userId: "creator" }, { userId: "member" }],
        }),
    },
    userProfile: { findMany: () => Promise.resolve(matches) },
    expenseShare: {
      create: ({ data }: { data: { expenseGroupId: string } }) => {
        assert.equal(data.expenseGroupId, "group");
        writes++;
        return Promise.resolve({ id: "share", participants: [] });
      },
      findUniqueOrThrow: () => Promise.resolve({ id: "share", participants: [] }),
    },
  };
  const service = new TransferService(
    {
      expenseShare: database.expenseShare,
      $transaction: (run: (client: typeof database) => Promise<unknown>) => run(database),
    } as never,
    {} as never,
    undefined,
    undefined,
    configuredExpiry,
  );
  const command = {
    totalAmount: "1200",
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "test",
    expenseGroupReference: "exg_group",
    participants: [{ participantRef: "alias", amount: "500" }],
  };
  for (const invalid of [
    [],
    [{ userId: "outsider" }],
    [{ userId: "member" }, { userId: "outsider" }],
  ]) {
    matches = invalid;
    await assert.rejects(service.createExpenseShare(command, "creator"), /unique member/u);
  }
  assert.equal(writes, 0);
  matches = [{ userId: "member" }];
  await service.createExpenseShare(command, "creator");
  assert.equal(writes, 1);
});

void test("an explicit guest can have a share in a private group without getting a payment request", async () => {
  let requests = 0;
  const guest = { participantRef: "ami invité", amount: 500n, userId: null };
  const database = {
    expenseGroup: {
      findFirst: () =>
        Promise.resolve({
          id: "group",
          countryCode: "ML",
          environment: "test",
          memberships: [{ userId: "creator" }],
        }),
    },
    expenseShare: {
      create({ data }: { data: { expenseGroupId: string; participants: { create: unknown[] } } }) {
        assert.equal(data.expenseGroupId, "group");
        assert.deepEqual(data.participants.create, [guest]);
        return Promise.resolve({ id: "share", participants: [guest] });
      },
      findUniqueOrThrow: () => Promise.resolve({ id: "share", participants: [guest] }),
    },
  };
  const service = new TransferService(
    {
      clientPaymentRequest: {
        findUnique: () => {
          requests++;
          return Promise.resolve(null);
        },
      },
      expenseShare: database.expenseShare,
      $transaction: (run: (client: typeof database) => Promise<unknown>) => run(database),
    } as never,
    {} as never,
    undefined,
    undefined,
    configuredExpiry,
  );
  const result = await service.createExpenseShare(
    {
      totalAmount: "1200",
      countryCode: "ML",
      currencyCode: "XOF",
      environment: "test",
      expenseGroupReference: "exg_group",
      participants: [{ participantRef: "Ami invité", amount: "500", externalGuest: true }],
    },
    "creator",
  );
  assert.deepEqual(result.participants, [guest]);
  assert.equal(requests, 0);
});

void test("single-recipient shares reuse the same thread; multi-recipient shares get one group", async () => {
  const keys: string[] = [];
  const shareGroups: (string | null)[] = [];
  const groupThreads: string[] = [];
  let groups = 0;
  const database = {
    userProfile: {
      findFirst: ({ where }: { where: { OR: { username: string }[] } }) =>
        Promise.resolve({ userId: `uid-${where.OR[0]?.username ?? "unknown"}` }),
    },
    expenseShare: {
      create: ({ data }: { data: { expenseGroupId: string | null } }) => {
        shareGroups.push(data.expenseGroupId);
        return Promise.resolve({ id: "share", participants: [] });
      },
      findUniqueOrThrow: () => Promise.resolve({ id: "share", participants: [] }),
    },
    expenseGroup: { create: () => Promise.resolve({ id: `group-${String(++groups)}` }) },
    paymentConversation: {
      upsert: ({ where }: { where: { directKey?: string; expenseGroupId?: string } }) => {
        if (where.directKey !== undefined) keys.push(where.directKey);
        if (where.expenseGroupId !== undefined) groupThreads.push(where.expenseGroupId);
        return Promise.resolve({ id: "conversation", publicReference: "pcv_thread" });
      },
    },
  };
  const prisma = {
    expenseShare: database.expenseShare,
    $transaction: (run: (client: typeof database) => Promise<unknown>) => run(database),
  } as never;
  const service = new TransferService(
    prisma,
    {} as never,
    undefined,
    new PaymentConversationService(prisma),
    configuredExpiry,
  );
  const command = {
    totalAmount: "1200",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    participants: [{ participantRef: "amina", amount: "300" }],
  };
  await service.createExpenseShare(command, "creator");
  await service.createExpenseShare(command, "creator");
  await service.createExpenseShare(
    {
      ...command,
      participants: [...command.participants, { participantRef: "moussa", amount: "500" }],
    },
    "creator",
  );
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
  assert.deepEqual(groupThreads, ["group-1"]);
  assert.deepEqual(shareGroups, [null, null, "group-1"]);
});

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
  const prisma = {
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
    expenseShare: database.expenseShare,
  } as never;
  const unavailable = new TransferService(prisma, {} as never);
  await assert.rejects(
    unavailable.createExpenseShare(input, "user-id"),
    ServiceUnavailableException,
  );
  assert.equal(created.length, 0);
  const service = new TransferService(prisma, {} as never, undefined, undefined, configuredExpiry);

  const before = Date.now();
  await service.createExpenseShare(input, "user-id");
  const saved = created.at(0) as { collectionExpiresAt: Date };
  assert.ok(saved.collectionExpiresAt.getTime() >= before + 12 * 86_400_000);
  assert.ok(saved.collectionExpiresAt.getTime() <= Date.now() + 12 * 86_400_000);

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
