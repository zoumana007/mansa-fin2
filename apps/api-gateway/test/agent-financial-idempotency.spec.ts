import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { AgentService } from "../src/agent/agent.service.js";
import { financialRequestFingerprint } from "../src/database/financial-idempotency.js";

const deposit = {
  customerWalletId: "wallet",
  amount: "10",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  description: "Dépôt test",
  idempotencyKey: "cash-test-key",
};
const withdrawal = {
  authorizationToken: "wdr_token",
  description: "Retrait test",
  idempotencyKey: "cash-test-key",
};

void test("both agent financial routes require matching header and body keys before database access", async () => {
  const service = new AgentService({} as never, {} as never, {} as never);
  await assert.rejects(
    service.createCashDepositIdempotent(deposit, "user", undefined),
    BadRequestException,
  );
  await assert.rejects(
    service.createCashDepositIdempotent(deposit, "user", "different"),
    ConflictException,
  );
  await assert.rejects(
    service.executeCashWithdrawalIdempotent(withdrawal, "user", undefined),
    BadRequestException,
  );
  await assert.rejects(
    service.executeCashWithdrawalIdempotent(withdrawal, "user", "different"),
    ConflictException,
  );
  for (const key of ["cash-p2:reserved", "cash-p2:" + "a".repeat(64)]) {
    await assert.rejects(
      service.createCashDepositIdempotent({ ...deposit, idempotencyKey: key }, "user", key),
      BadRequestException,
    );
    await assert.rejects(
      service.executeCashWithdrawalIdempotent({ ...withdrawal, idempotencyKey: key }, "user", key),
      BadRequestException,
    );
  }
});

void test("legacy deposits cannot replay another agent's result or an unconfirmed operation", async () => {
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify([
        deposit.customerWalletId,
        deposit.amount,
        deposit.currencyCode,
        deposit.countryCode,
        deposit.environment,
        deposit.description,
      ]),
    )
    .digest("hex");
  const existing = {
    initiatedByUserId: "other",
    requestHash,
    status: "COMPLETED",
    ledgerTransactionId: "posting",
    amount: 10n,
    feeAmount: 0n,
    agentCommissionAmount: 0n,
  };
  const service = new AgentService(
    { cashDeposit: { findUnique: () => Promise.resolve(existing) } } as never,
    {} as never,
    {} as never,
  );
  await assert.rejects(service.createCashDeposit(deposit, "user"), ConflictException);
  existing.initiatedByUserId = "user";
  existing.status = "PROCESSING";
  await assert.rejects(service.createCashDeposit(deposit, "user"), ConflictException);
});

void test("legacy withdrawal replays reject changed descriptions and incomplete operations", async () => {
  const existing = {
    initiatedByUserId: "user",
    status: "COMPLETED",
    ledgerTransactionId: "posted",
    amount: 10n,
    feeAmount: 0n,
    agentCommissionAmount: 0n,
    requestHash: createHash("sha256")
      .update(JSON.stringify(["auth", withdrawal.description]))
      .digest("hex"),
  };
  const authorization = {
    id: "auth",
    cashAgent: { ownerUserId: "user", status: "ACTIVE" },
    withdrawal: existing,
  };
  const database = {
    cashWithdrawalAuthorization: { findUnique: () => Promise.resolve(authorization) },
  };
  const service = new AgentService(
    {
      $transaction: (operation: (tx: unknown) => Promise<unknown>) => operation(database),
    } as never,
    {} as never,
    {} as never,
  );
  assert.equal(
    (await service.executeCashWithdrawal(withdrawal, "user")).cashReleaseAuthorized,
    true,
  );
  await assert.rejects(
    service.executeCashWithdrawal({ ...withdrawal, description: "changed" }, "user"),
    ConflictException,
  );
  existing.status = "PROCESSING";
  await assert.rejects(service.executeCashWithdrawal(withdrawal, "user"), ConflictException);
});

void test("a withdrawal cache never bypasses current agent ownership or active status", async () => {
  const owner = "00000000-0000-4000-8000-000000000001";
  let transactions = 0;
  const authorization = {
    id: "auth",
    cashAgentId: "agent",
    environment: "test",
    cashAgent: { ownerUserId: owner, status: "ACTIVE" },
  };
  const hash = financialRequestFingerprint({
    authorizationId: "auth",
    cashAgentId: "agent",
    environment: "test",
    description: withdrawal.description,
    idempotencyKey: withdrawal.idempotencyKey,
  });
  const tx = {
    $executeRaw: () => Promise.resolve(0),
    $queryRaw: () =>
      Promise.resolve([
        {
          request_hash: hash,
          state: "COMPLETED",
          response_status: 201,
          response_body: { id: "paid", status: "COMPLETED" },
        },
      ]),
  };
  const service = new AgentService(
    {
      cashWithdrawalAuthorization: { findUnique: () => Promise.resolve(authorization) },
      $transaction: (operation: (database: unknown) => Promise<unknown>) => {
        transactions++;
        return operation(tx);
      },
    } as never,
    {} as never,
    {} as never,
  );
  assert.deepEqual(
    await service.executeCashWithdrawalIdempotent(withdrawal, owner, withdrawal.idempotencyKey),
    { id: "paid", status: "COMPLETED" },
  );
  await assert.rejects(
    service.executeCashWithdrawalIdempotent(withdrawal, "other", withdrawal.idempotencyKey),
    BadRequestException,
  );
  authorization.cashAgent.status = "SUSPENDED";
  await assert.rejects(
    service.executeCashWithdrawalIdempotent(withdrawal, owner, withdrawal.idempotencyKey),
    BadRequestException,
  );
  assert.equal(transactions, 1);
});

void test("a withdrawal key already bound to another historical authorization cannot debit again", async () => {
  const authorization = {
    id: "new-auth",
    environment: "test",
    status: "ACTIVE",
    expiresAt: new Date(Date.now() + 60_000),
    cashAgent: { ownerUserId: "user", status: "ACTIVE" },
    withdrawal: null,
  };
  const previous = {
    initiatedByUserId: "user",
    status: "COMPLETED",
    ledgerTransactionId: "posted",
    requestHash: createHash("sha256")
      .update(JSON.stringify(["old-auth", withdrawal.description]))
      .digest("hex"),
  };
  const database = {
    cashWithdrawalAuthorization: { findUnique: () => Promise.resolve(authorization) },
    cashWithdrawal: { findUnique: () => Promise.resolve(previous) },
  };
  const service = new AgentService(
    {
      $transaction: (operation: (tx: unknown) => Promise<unknown>) => operation(database),
    } as never,
    {} as never,
    {} as never,
  );
  await assert.rejects(service.executeCashWithdrawal(withdrawal, "user"), ConflictException);
});
