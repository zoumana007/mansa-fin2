import assert from "node:assert/strict";
import test from "node:test";

import { ClientCashService } from "../src/agent/client-cash.service.js";

void test("client cash directory exposes only active public agent fields for the owned wallet context", async () => {
  let walletWhere: unknown;
  const prisma = {
    wallet: {
      findFirst: (input: { where: unknown }) => {
        walletWhere = input.where;
        return Promise.resolve({
          id: "11111111-1111-4111-8111-111111111111",
          countryCode: "ML",
          currencyCode: "XOF",
          environment: "production",
          status: "ACTIVE",
        });
      },
    },
    cashAgent: {
      findMany: () =>
        Promise.resolve([
          {
            publicReference: "agt_public_1",
            type: "STANDARD",
            status: "ACTIVE",
            countryCode: "ML",
            activatedAt: new Date("2026-09-01T00:00:00.000Z"),
          },
        ]),
    },
  };
  const agents = {
    quoteFee: () => {
      return Promise.reject(new Error("unused"));
    },
  };
  const service = new ClientCashService(prisma as never, agents as never, {} as never, {} as never);

  const result = await service.listVisibleAgents("user-1", "11111111-1111-4111-8111-111111111111");
  assert.equal(result.agents.length, 1);
  assert.equal(result.agents[0]?.publicReference, "agt_public_1");
  assert.equal(result.agents[0].address, null);
  assert.equal(result.locationDataAvailable, false);
  assert.equal("floatAccounts" in result.agents[0], false);
  assert.deepEqual(walletWhere, {
    id: "11111111-1111-4111-8111-111111111111",
    ownerType: "USER",
    ownerUserId: "user-1",
    status: "ACTIVE",
  });
});

void test("client cash fee quote derives country currency and environment from the owned wallet", async () => {
  const prisma = {
    wallet: {
      findFirst: () =>
        Promise.resolve({
          id: "11111111-1111-4111-8111-111111111111",
          countryCode: "ML",
          currencyCode: "XOF",
          environment: "production",
          status: "ACTIVE",
        }),
    },
    cashAgent: { findMany: () => Promise.resolve([]) },
  };
  let feeInput: unknown = null;
  const agents = {
    quoteFee: (input: unknown) => {
      feeInput = input;
      return Promise.resolve({
        operationType: "WITHDRAWAL",
        currencyCode: "XOF",
        amount: "10000",
        feeAmount: "100",
        agentCommissionAmount: "50",
        mansaRevenueAmount: "50",
        totalCustomerDebit: "10100",
        ruleVersion: 3,
        effectiveFrom: new Date("2026-09-01T00:00:00.000Z"),
        effectiveTo: null,
      });
    },
  };
  const service = new ClientCashService(prisma as never, agents as never, {} as never, {} as never);

  const quote = await service.quoteFee("user-1", {
    walletId: "11111111-1111-4111-8111-111111111111",
    operationType: "WITHDRAWAL",
    amount: "10000",
  });

  assert.deepEqual(feeInput, {
    operationType: "WITHDRAWAL",
    amount: "10000",
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "production",
  });
  assert.equal(quote.totalCustomerDebit, "10100");
  assert.equal("agentCommissionAmount" in quote, false);
  assert.equal("mansaRevenueAmount" in quote, false);
});

void test("client withdrawal authorization derives its financial context from the owned wallet", async () => {
  const prisma = {
    wallet: {
      findFirst: () =>
        Promise.resolve({
          id: "11111111-1111-4111-8111-111111111111",
          countryCode: "ML",
          currencyCode: "XOF",
          environment: "production",
          status: "ACTIVE",
        }),
    },
  };
  let authorizationInput: unknown;
  let authorizationUserId: unknown;
  const agents = {
    authorizeCashWithdrawal: (input: unknown, userId: string) => {
      authorizationInput = input;
      authorizationUserId = userId;
      return Promise.resolve({
        authorizationId: "authorization-1",
        authorizationToken: "wdr_secret-once",
        amount: "10000",
        feeAmount: "100",
        totalCustomerDebit: "10100",
        feeRuleId: "internal-fee-rule",
        feeRuleVersion: 3,
        limitRuleId: "internal-limit-rule",
        limitRuleVersion: 2,
        expiresAt: new Date("2026-09-17T12:05:00.000Z"),
      });
    },
  };
  const service = new ClientCashService(prisma as never, agents as never, {} as never, {} as never);

  const result = await service.authorizeWithdrawal("user-1", {
    walletId: "11111111-1111-4111-8111-111111111111",
    agentReference: "agt_public_1",
    amount: "10000",
  });

  assert.deepEqual(authorizationInput, {
    customerWalletId: "11111111-1111-4111-8111-111111111111",
    agentReference: "agt_public_1",
    amount: "10000",
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "production",
  });
  assert.equal(authorizationUserId, "user-1");
  assert.equal(result.currencyCode, "XOF");
  assert.equal(result.status, "ACTIVE");
  assert.equal("feeRuleId" in result, false);
  assert.equal("limitRuleId" in result, false);
});

void test("client can atomically cancel only its own active withdrawal authorization", async () => {
  let findWhere: unknown;
  let updateWhere: unknown;
  let auditData: unknown;
  const database = {
    cashWithdrawalAuthorization: {
      findFirst: (input: { where: unknown }) => {
        findWhere = input.where;
        return Promise.resolve({
          id: "22222222-2222-4222-8222-222222222222",
          cashAgentId: "agent-1",
          status: "ACTIVE",
          expiresAt: new Date(Date.now() + 60_000),
          amount: 10_000n,
          feeAmount: 100n,
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
        });
      },
      updateMany: (input: { where: unknown }) => {
        updateWhere = input.where;
        return Promise.resolve({ count: 1 });
      },
    },
    cashNetworkAudit: {
      create: (input: { data: unknown }) => {
        auditData = input.data;
        return Promise.resolve({ id: "audit-1" });
      },
    },
  };
  const prisma = { $transaction: (callback: (database: unknown) => unknown) => callback(database) };
  const notifications = { createWithClient: () => Promise.resolve({ id: "notification-1" }) };
  const service = new ClientCashService(
    prisma as never,
    {} as never,
    {} as never,
    notifications as never,
  );

  const result = await service.cancelWithdrawalAuthorization(
    "user-1",
    "22222222-2222-4222-8222-222222222222",
  );

  assert.deepEqual(findWhere, {
    id: "22222222-2222-4222-8222-222222222222",
    customerUserId: "user-1",
  });
  assert.deepEqual(updateWhere, {
    id: "22222222-2222-4222-8222-222222222222",
    customerUserId: "user-1",
    status: "ACTIVE",
    expiresAt: { gt: result.cancelledAt },
  });
  assert.deepEqual(auditData, {
    cashAgentId: "agent-1",
    actorUserId: "user-1",
    action: "client.cash_withdrawal_authorization.cancel",
    previousValue: { status: "ACTIVE" },
    newValue: { status: "CANCELLED" },
  });
  assert.equal(result.status, "CANCELLED");
});

void test("client cash history is owner-scoped and merges deposits and withdrawals", async () => {
  const depositDate = new Date("2026-09-01T00:00:00.000Z");
  const withdrawalDate = new Date("2026-09-02T00:00:00.000Z");
  const capturedWhere: unknown[] = [];
  const base = {
    status: "COMPLETED",
    currencyCode: "XOF",
    countryCode: "ML",
    completedAt: withdrawalDate,
    cashAgent: { publicReference: "agt_public_1" },
    receipt: { id: "receipt-1" },
  };
  const prisma = {
    cashDeposit: {
      findMany: (input: { where: unknown }) => {
        capturedWhere.push(input.where);
        return Promise.resolve([
          {
            ...base,
            id: "deposit-1",
            publicReference: "DEP-1",
            amount: 10_000n,
            feeAmount: 100n,
            createdAt: depositDate,
          },
        ]);
      },
    },
    cashWithdrawal: {
      findMany: (input: { where: unknown }) => {
        capturedWhere.push(input.where);
        return Promise.resolve([
          {
            ...base,
            id: "withdrawal-1",
            publicReference: "WDR-1",
            amount: 5_000n,
            feeAmount: 50n,
            createdAt: withdrawalDate,
          },
        ]);
      },
    },
  };
  const service = new ClientCashService(prisma as never, {} as never, {} as never, {} as never);

  const result = await service.listTransactions("user-1");

  assert.deepEqual(capturedWhere, [
    { customerWallet: { ownerType: "USER", ownerUserId: "user-1" } },
    { customerWallet: { ownerType: "USER", ownerUserId: "user-1" } },
  ]);
  const [withdrawal, deposit] = result;
  assert.ok(withdrawal);
  assert.ok(deposit);
  assert.equal(withdrawal.operationType, "WITHDRAWAL");
  assert.equal(withdrawal.totalCustomerAmount, "5050");
  assert.equal(deposit.operationType, "DEPOSIT");
  assert.equal(deposit.totalCustomerAmount, "9900");
});

void test("client withdrawal authorization reads persist expiry and never expose token hashes", async () => {
  let dueWhere: unknown;
  let expiryWhere: unknown;
  let readWhere: unknown;
  let readSelect: unknown;
  const prisma = {
    cashWithdrawalAuthorization: {
      updateMany: (input: { where: unknown }) => {
        expiryWhere = input.where;
        return Promise.resolve({ count: 1 });
      },
      findMany: (input: { where: unknown; select: unknown }) => {
        if ((input.where as { status?: string }).status === "ACTIVE") {
          dueWhere = input.where;
          return Promise.resolve([
            {
              id: "authorization-1",
              amount: 10_000n,
              feeAmount: 100n,
              currencyCode: "XOF",
              countryCode: "ML",
              environment: "test",
            },
          ]);
        }
        readWhere = input.where;
        readSelect = input.select;
        return Promise.resolve([
          {
            id: "authorization-1",
            status: "EXPIRED",
            amount: 10_000n,
            feeAmount: 100n,
            currencyCode: "XOF",
            expiresAt: new Date("2026-09-17T12:05:00.000Z"),
            consumedAt: null,
            createdAt: new Date("2026-09-17T12:00:00.000Z"),
            cashAgent: { publicReference: "agt_public_1" },
            withdrawal: null,
          },
        ]);
      },
    },
    $transaction: (callback: (database: unknown) => unknown) => callback(prisma),
  };
  const notifications = { createWithClient: () => Promise.resolve({ id: "notification-1" }) };
  const service = new ClientCashService(
    prisma as never,
    {} as never,
    {} as never,
    notifications as never,
  );

  const result = await service.listWithdrawalAuthorizations("user-1");

  assert.deepEqual(readWhere, { customerUserId: "user-1" });
  assert.equal(JSON.stringify(readSelect).includes("tokenHash"), false);
  const authorization = result[0];
  assert.ok(authorization);
  assert.equal(authorization.status, "EXPIRED");
  assert.equal(authorization.totalCustomerDebit, "10100");
  assert.equal("authorizationToken" in authorization, false);
  const due = dueWhere as {
    customerUserId: string;
    status: string;
    expiresAt: { lte: Date };
  };
  assert.equal(due.customerUserId, "user-1");
  assert.equal(due.status, "ACTIVE");
  assert.ok(due.expiresAt.lte instanceof Date);
  assert.deepEqual(expiryWhere, {
    id: "authorization-1",
    customerUserId: "user-1",
    status: "ACTIVE",
  });
});

void test("cash disputes are owner-scoped and delegated idempotently to Support", async () => {
  const queries: unknown[] = [];
  const prisma = {
    cashDeposit: {
      findFirst: (input: { where: unknown }) => {
        queries.push(input.where);
        return Promise.resolve({
          id: "deposit-1",
          publicReference: "DEP-2026-1",
          amount: 10_000n,
          feeAmount: 100n,
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
        });
      },
    },
    cashWithdrawal: {
      findFirst: (input: { where: unknown }) => {
        queries.push(input.where);
        return Promise.resolve(null);
      },
    },
  };
  let supportCall: unknown[] = [];
  const support = {
    createSelfIdempotent: (...input: unknown[]) => {
      supportCall = input;
      return Promise.resolve({ id: "ticket-1", publicReference: "sup_public" });
    },
  };
  const notifications = { create: () => Promise.resolve({ id: "notification-1" }) };
  const service = new ClientCashService(
    prisma as never,
    {} as never,
    support as never,
    notifications as never,
  );

  const result = await service.openDispute("user-1", "deposit-1", {
    reason: "Le montant remis ne correspond pas à mon dépôt.",
  });

  assert.deepEqual(queries, [
    {
      id: "deposit-1",
      customerWallet: { ownerType: "USER", ownerUserId: "user-1" },
    },
    {
      id: "deposit-1",
      customerWallet: { ownerType: "USER", ownerUserId: "user-1" },
    },
  ]);
  assert.deepEqual(supportCall, [
    {
      productCode: "cash_network",
      categoryCode: "cash_deposit_dispute",
      subject: "Contestation Cash DEP-2026-1",
      description: "Le montant remis ne correspond pas à mon dépôt.",
      priority: "NORMAL",
      correlationId: "DEP-2026-1",
    },
    "user-1",
    "deposit:deposit-1",
  ]);
  assert.equal(result.id, "ticket-1");
});
