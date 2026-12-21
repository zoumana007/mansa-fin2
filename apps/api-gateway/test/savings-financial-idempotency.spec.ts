import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { SavingsService } from "../src/savings/savings.service.js";
import { financialRequestFingerprint } from "../src/database/financial-idempotency.js";

void test("both savings directions require matching header and body keys before database access", async () => {
  const service = new SavingsService({} as never, {} as never, {} as never);
  const input = { walletId: "wallet", amount: "10", idempotencyKey: "savings-test-key" };
  for (const withdraw of [false, true]) {
    await assert.rejects(
      service.movementIdempotent("user", "vault", input, undefined, withdraw),
      BadRequestException,
    );
    await assert.rejects(
      service.movementIdempotent("user", "vault", input, "different-key", withdraw),
      ConflictException,
    );
  }
});

const actor = "00000000-0000-4000-8000-000000000001";
const wallet = {
  id: "main",
  ledgerAccountId: "main-ledger",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
};
const vault = {
  id: "vault",
  status: "ACTIVE",
  withdrawalPolicy: "FREE",
  wallet: { ...wallet, id: "savings", ledgerAccountId: "savings-ledger" },
};
const command = { walletId: wallet.id, amount: "10", idempotencyKey: "savings-key" };
const fingerprint = financialRequestFingerprint({
  vaultId: vault.id,
  environment: "test",
  ...command,
});

void test("cached savings responses survive servicing shutdown but never bypass current ownership", async () => {
  for (const withdraw of [false, true]) {
    let owned = true;
    let transactions = 0;
    const tx = {
      $executeRaw: () => Promise.resolve(0),
      $queryRaw: () =>
        Promise.resolve([
          {
            request_hash: fingerprint,
            state: "COMPLETED",
            response_status: 201,
            response_body: { id: "posted", status: "POSTED" },
          },
        ]),
    };
    const service = new SavingsService(
      {
        clientSavingsVault: { findFirst: () => Promise.resolve(owned ? vault : null) },
        clientSavingsVaultParticipant: { findFirst: () => Promise.resolve(null) },
        wallet: { findFirst: () => Promise.resolve(wallet) },
        $transaction: async (operation: (client: unknown) => Promise<unknown>) => {
          transactions++;
          return operation(tx);
        },
      } as never,
      { evaluate: () => Promise.resolve({ allowed: false }) } as never,
      {} as never,
    );
    assert.deepEqual(
      await service.movementIdempotent(actor, vault.id, command, command.idempotencyKey, withdraw),
      { id: "posted", status: "POSTED" },
    );
    await assert.rejects(
      service.movementIdempotent(
        actor,
        vault.id,
        { ...command, amount: "11" },
        command.idempotencyKey,
        withdraw,
      ),
      ConflictException,
    );
    owned = false;
    await assert.rejects(
      service.movementIdempotent(actor, vault.id, command, command.idempotencyKey, withdraw),
      NotFoundException,
    );
    assert.equal(transactions, 2);
  }
});

void test("new savings movements cannot bypass a disabled servicing capability or withdrawal policy", async () => {
  for (const enabled of [false, true]) {
    let locks = 0;
    const tx = {
      $executeRaw: () => Promise.resolve(1),
      $queryRaw: () =>
        Promise.resolve([
          {
            request_hash: fingerprint,
            state: "PENDING",
            response_status: null,
            response_body: null,
          },
        ]),
      ledgerTransaction: { findUnique: () => Promise.resolve(null) },
      clientSavingsVault: {
        updateMany: (query: { where: { withdrawalPolicy: string } }) => {
          locks++;
          assert.equal(query.where.withdrawalPolicy, "FREE");
          return Promise.resolve({ count: 0 });
        },
      },
    };
    const service = new SavingsService(
      {
        clientSavingsVault: {
          findFirst: () => Promise.resolve({ ...vault, withdrawalPolicy: "OWNER_APPROVAL" }),
        },
        wallet: { findFirst: () => Promise.resolve(wallet) },
        $transaction: async (operation: (client: unknown) => Promise<unknown>) => operation(tx),
      } as never,
      { evaluate: () => Promise.resolve({ allowed: enabled, servicingEnabled: enabled }) } as never,
      {
        postTransactionWithClient: () => {
          throw new Error("must not post");
        },
      } as never,
    );
    await assert.rejects(
      service.movementIdempotent(actor, vault.id, command, command.idempotencyKey, true),
      ConflictException,
    );
    assert.equal(locks, enabled ? 1 : 0);
  }
});
