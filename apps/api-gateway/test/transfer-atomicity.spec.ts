import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException } from "@nestjs/common";

import { TransferService } from "../src/transfer/transfer.service.js";

const input = {
  senderWalletId: "00000000-0000-4000-8000-000000000001",
  recipientHandle: "recipient",
  amount: "1000",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  idempotencyKey: "atomic-transfer",
  message: "Test atomique",
} as const;

const recipient = {
  userId: "recipient-user-id",
  mansaIdentifier: "@recipient",
  user: {
    kycProfile: { status: "APPROVED", expiresAt: null },
    wallets: [{ id: "00000000-0000-4000-8000-000000000002" }],
  },
};

function createHarness(
  options: {
    failAudit?: boolean;
    serializationFailure?: boolean;
    dailyAmountLimit?: bigint;
    consumedAmount?: bigint;
    minimumKycLevel?: "LEVEL_0" | "LEVEL_1" | "LEVEL_2" | "LEVEL_3";
    senderKycLevel?: "LEVEL_0" | "LEVEL_1" | "LEVEL_2" | "LEVEL_3";
    withNotifications?: boolean;
    reviewedTransfer?: boolean;
  } = {},
) {
  let committedPayment = false;
  let committedTransfer: Record<string, unknown> | null = null;
  let transactionClient: object | undefined;
  let paymentClient: object | undefined;
  let paymentCalls = 0;
  let createdReceipt: Record<string, unknown> | null = null;
  let reviewedTransferUpdate: { where: unknown; data: unknown } | null = null;
  const conversationCalls: { client: object; input: unknown }[] = [];
  const notificationCalls: { input: { recipientUserId: string; type: string }; client: object }[] =
    [];

  const database = {
    kycProfile: {
      findUnique: () =>
        Promise.resolve({
          status: "APPROVED",
          level: options.senderKycLevel ?? "LEVEL_0",
          expiresAt: null,
        }),
    },
    wallet: {
      findFirst: () =>
        Promise.resolve({
          countryCode: "ML",
          currencyCode: "XOF",
          environment: "test",
          status: "ACTIVE",
        }),
    },
    p2pLimitRule: {
      findMany: () =>
        Promise.resolve([
          {
            id: "p2p-rule-id",
            version: 1,
            minimumAmount: 1n,
            maximumAmount: 10_000n,
            minimumKycLevel: options.minimumKycLevel ?? "LEVEL_0",
            dailyAmountLimit: options.dailyAmountLimit ?? null,
            weeklyAmountLimit: null,
            monthlyAmountLimit: null,
          },
        ]),
      findUnique: () =>
        Promise.resolve({
          dailyAmountLimit: options.dailyAmountLimit ?? null,
          weeklyAmountLimit: null,
          monthlyAmountLimit: null,
        }),
    },
    p2pLimitCounter: {
      findMany: () =>
        Promise.resolve(
          options.dailyAmountLimit === undefined
            ? []
            : [{ windowType: "DAILY", consumedAmount: options.consumedAmount ?? 0n }],
        ),
      findUnique: () =>
        Promise.resolve(
          options.dailyAmountLimit === undefined
            ? null
            : { consumedAmount: options.consumedAmount ?? 0n },
        ),
      upsert: () => Promise.resolve({}),
    },
    payOperatingContext: {
      findMany: () =>
        Promise.resolve([
          {
            methodCapabilities: [
              {
                enabled: true,
                countryReady: true,
                legalReady: true,
                complianceReady: true,
                riskReady: true,
                pricingReady: true,
                providerReady: true,
              },
            ],
            pricingRules: [
              {
                id: "pricing-rule-id",
                version: 1,
                fixedFeeAmount: 0n,
                variableFeeBps: 0,
                minimumFeeAmount: null,
                maximumFeeAmount: null,
                taxBps: 0,
                mansaCommissionBps: 0,
                merchantCommissionBps: 0,
                partnerCommissionBps: 0,
              },
            ],
            transferPricingLedgerBinding: {
              feeRevenueLedgerAccountId: "fee-ledger-account-id",
              taxLedgerAccountId: null,
              commissionLedgerAccountId: null,
            },
          },
        ]),
    },
    userProfile: {
      findFirst: () => Promise.resolve(recipient),
    },
    transfer: {
      findUnique: () => Promise.resolve(committedTransfer),
      findFirst: () =>
        Promise.resolve(
          options.reviewedTransfer
            ? {
                id: "reviewed-transfer-id",
                senderWalletId: input.senderWalletId,
                recipientHandle: input.recipientHandle,
                amount: BigInt(input.amount),
                currencyCode: input.currencyCode,
                countryCode: input.countryCode,
                environment: input.environment,
                message: input.message,
              }
            : null,
        ),
      create: ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: "transfer-id",
          feeAmount: 0n,
          createdAt: new Date("2026-08-21T12:00:00.000Z"),
          ...data,
        }),
      updateMany: ({ where, data }: { where: unknown; data: unknown }) => {
        reviewedTransferUpdate = { where, data };
        return Promise.resolve({ count: 1 });
      },
    },
    transferReceipt: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        createdReceipt = { id: "receipt-id", status: "ISSUED", ...data };
        return Promise.resolve(createdReceipt);
      },
    },
    transferAudit: {
      create: () =>
        options.failAudit
          ? Promise.reject(new Error("transfer audit unavailable"))
          : Promise.resolve({ id: "audit-id" }),
    },
  };
  const prisma = {
    transfer: {
      findUnique: () => Promise.resolve(committedTransfer),
    },
    $transaction: async (
      operation: (client: typeof database) => Promise<unknown>,
      config: unknown,
    ) => {
      assert.deepEqual(config, { isolationLevel: "Serializable" });
      if (options.serializationFailure) {
        const error = new Error("serialization conflict");
        Object.assign(error, { code: "P2034" });
        throw error;
      }
      transactionClient = database;
      const result = await operation(database);
      committedPayment = true;
      committedTransfer = result as Record<string, unknown>;
      return result;
    },
  };
  const payments = {
    createInternalWithClient: (client: object) => {
      paymentCalls += 1;
      paymentClient = client;
      return Promise.resolve({ id: "payment-id" });
    },
  };
  const conversations = {
    ensureDirectWithClient: (client: object, conversationInput: unknown) => {
      conversationCalls.push({ client, input: conversationInput });
      return Promise.resolve({ id: "conversation-id", publicReference: "pcv_test" });
    },
  };

  return {
    service: new TransferService(
      prisma as never,
      payments as never,
      options.withNotifications
        ? ({
            createWithClient: (
              client: object,
              input: { recipientUserId: string; type: string },
            ) => {
              notificationCalls.push({ client, input });
              return Promise.resolve({ id: "notification-id" });
            },
          } as never)
        : undefined,
      conversations as never,
    ),
    state: () => ({
      committedPayment,
      committedTransfer,
      paymentCalls,
      paymentClient,
      transactionClient,
      createdReceipt,
      reviewedTransferUpdate,
      notificationCalls,
      conversationCalls,
    }),
  };
}

void test("Transfer delegates Payment posting to the same serializable transaction client", async () => {
  const harness = createHarness();

  const transfer = await harness.service.createMansa(input, "sender-user-id");

  assert.equal(transfer.id, "transfer-id");
  assert.equal(transfer.receiptId, "receipt-id");
  assert.equal(transfer.receiptReference, harness.state().createdReceipt?.publicReference);
  assert.equal("receipt" in transfer, false);
  assert.equal(harness.state().committedPayment, true);
  assert.equal(harness.state().paymentCalls, 1);
  assert.equal(harness.state().paymentClient, harness.state().transactionClient);
  assert.equal(harness.state().createdReceipt?.transferId, "transfer-id");
  assert.equal(harness.state().createdReceipt?.totalAmount, 1_000n);
  assert.deepEqual(harness.state().conversationCalls, [
    {
      client: harness.state().transactionClient,
      input: {
        firstUserId: "sender-user-id",
        secondUserId: "recipient-user-id",
        countryCode: "ML",
        environment: "test",
      },
    },
  ]);
});

void test("a transfer audit failure rejects the enclosing transaction callback", async () => {
  const harness = createHarness({ failAudit: true });

  await assert.rejects(
    harness.service.createMansa(input, "sender-user-id"),
    /transfer audit unavailable/,
  );

  assert.equal(harness.state().committedPayment, false);
  assert.equal(harness.state().committedTransfer, null);
  assert.equal(harness.state().paymentClient, harness.state().transactionClient);
});

void test("a completed transfer notifies both parties through its transaction client", async () => {
  const harness = createHarness({ withNotifications: true });

  await harness.service.createMansa(input, "sender-user-id");

  assert.deepEqual(
    harness.state().notificationCalls.map((call) => call.input.type),
    ["transfer.mansa.completed", "transfer.mansa.received"],
  );
  assert.equal(harness.state().notificationCalls[0]?.client, harness.state().transactionClient);
  assert.equal(harness.state().notificationCalls[1]?.client, harness.state().transactionClient);
});

void test("a reviewed transfer is reconfirmed once and replaced atomically", async () => {
  const harness = createHarness({ reviewedTransfer: true });

  const transfer = await harness.service.reconfirmReviewedMansa(
    "reviewed-transfer-id",
    { ...input, idempotencyKey: "reviewed-transfer-reconfirm" },
    "sender-user-id",
  );

  assert.equal(transfer.reviewedTransferId, "reviewed-transfer-id");
  assert.equal(harness.state().paymentCalls, 1);
  assert.deepEqual(harness.state().reviewedTransferUpdate, {
    where: { id: "reviewed-transfer-id", status: "PENDING_CONFIRMATION" },
    data: { status: "CANCELLED", failureCode: "REPLACED_AFTER_REVIEW" },
  });
});

void test("an idempotent replay returns the committed transfer without reposting Payment", async () => {
  const harness = createHarness();

  const first = await harness.service.createMansa(input, "sender-user-id");
  const second = await harness.service.createMansa(input, "sender-user-id");

  assert.deepEqual(second, first);
  assert.equal(harness.state().paymentCalls, 1);
});

void test("a serialization conflict asks the caller to retry safely", async () => {
  const harness = createHarness({ serializationFailure: true });

  await assert.rejects(
    harness.service.createMansa(input, "sender-user-id"),
    (error: unknown) =>
      error instanceof ConflictException && error.message.includes("retry safely"),
  );
});

void test("a P2P daily limit rejects before payment posting", async () => {
  const harness = createHarness({ dailyAmountLimit: 1_000n, consumedAmount: 1n });

  await assert.rejects(harness.service.createMansa(input, "sender-user-id"), /P2P limits/);

  assert.equal(harness.state().paymentCalls, 0);
});

void test("insufficient P2P KYC holds the transfer for review without payment posting", async () => {
  const harness = createHarness({ minimumKycLevel: "LEVEL_2", senderKycLevel: "LEVEL_1" });

  const transfer = await harness.service.createMansa(input, "sender-user-id");

  assert.equal(transfer.status, "UNDER_REVIEW");
  assert.equal(harness.state().paymentCalls, 0);
});
