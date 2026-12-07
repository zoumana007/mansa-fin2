/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";

import { SavingsService } from "../src/savings/savings.service.js";

const allowed = { allowed: true, newOperationsEnabled: true, servicingEnabled: true };
const vault = {
  id: "vault-a",
  status: "ACTIVE",
  withdrawalPolicy: "FREE",
  wallet: {
    id: "savings-wallet",
    ledgerAccountId: "savings-account",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "DEVELOPMENT",
  },
};
const source = {
  id: "main-wallet",
  ledgerAccountId: "main-account",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "DEVELOPMENT",
};

test("savings vault rejects oversized target and seed amounts before reserving a wallet", async () => {
  let walletReads = 0;
  const service = new SavingsService(
    {
      clientSavingsVault: { findUnique: () => Promise.resolve(null) },
      wallet: {
        findFirst: () => {
          walletReads++;
          return Promise.resolve(source);
        },
      },
    } as never,
    {} as never,
    {} as never,
  );
  const command = {
    sourceWalletId: "wallet",
    title: "Voyage",
    category: "Voyage",
    idempotencyKey: "creation-key",
  };
  await assert.rejects(
    service.create("owner", { ...command, targetAmount: "9223372036854775808" }),
    /Invalid savings amount/u,
  );
  await assert.rejects(
    service.create("owner", { ...command, initialContribution: "99999999999999999999" }),
    /Invalid savings amount/u,
  );
  await assert.rejects(service.create("owner", { ...command, title: " " }), /title and category/u);
  assert.equal(walletReads, 0);
});

test("savings vault funding posts a balanced transfer from the source wallet", async () => {
  let posted: Record<string, unknown> | undefined;
  const database = {
    clientSavingsVault: { updateMany: () => Promise.resolve({ count: 1 }) },
    wallet: { findFirst: () => Promise.resolve(source) },
    ledgerEntry: {
      groupBy: () =>
        Promise.resolve([
          { direction: "CREDIT", _sum: { amount: 800n } },
          { direction: "DEBIT", _sum: { amount: 100n } },
        ]),
    },
  };
  const service = new SavingsService(
    {
      clientSavingsVault: { findFirst: () => Promise.resolve(vault) },
      ledgerTransaction: { findUnique: () => Promise.resolve(null) },
      wallet: { findFirst: () => Promise.resolve(source) },
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { evaluate: () => Promise.resolve(allowed) } as never,
    {
      postTransactionWithClient: (_database: unknown, input: Record<string, unknown>) => {
        posted = input;
        return Promise.resolve({ id: "ledger-a", status: "POSTED" });
      },
    } as never,
  );

  await service.fund("user-a", "vault-a", {
    walletId: "main-wallet",
    amount: "300",
    idempotencyKey: "fund-vault-a",
  });

  assert.ok(posted);
  assert.equal(posted.type, "SAVINGS_VAULT_FUND");
  assert.deepEqual(posted.entries, [
    {
      accountId: "main-account",
      direction: "DEBIT",
      amount: "300",
      label: "Alimentation du coffre",
    },
    {
      accountId: "savings-account",
      direction: "CREDIT",
      amount: "300",
      label: "Alimentation du coffre",
    },
  ]);
});

test("savings vault withdrawal posts the inverse balanced transfer", async () => {
  let posted: Record<string, unknown> | undefined;
  const database = {
    clientSavingsVault: { updateMany: () => Promise.resolve({ count: 1 }) },
    wallet: { findFirst: () => Promise.resolve(source) },
    ledgerEntry: {
      groupBy: () => Promise.resolve([{ direction: "CREDIT", _sum: { amount: 300n } }]),
    },
  };
  const service = new SavingsService(
    {
      clientSavingsVault: { findFirst: () => Promise.resolve(vault) },
      ledgerTransaction: { findUnique: () => Promise.resolve(null) },
      wallet: { findFirst: () => Promise.resolve(source) },
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { evaluate: () => Promise.resolve(allowed) } as never,
    {
      postTransactionWithClient: (_database: unknown, input: Record<string, unknown>) => {
        posted = input;
        return Promise.resolve({ id: "ledger-a", status: "POSTED" });
      },
    } as never,
  );

  await service.withdraw("user-a", "vault-a", {
    walletId: "main-wallet",
    amount: "300",
    idempotencyKey: "withdraw-vault-a",
  });

  assert.ok(posted);
  assert.equal(posted.type, "SAVINGS_VAULT_WITHDRAWAL");
  assert.deepEqual(posted.entries, [
    { accountId: "savings-account", direction: "DEBIT", amount: "300", label: "Retrait du coffre" },
    { accountId: "main-account", direction: "CREDIT", amount: "300", label: "Retrait du coffre" },
  ]);
});

test("savings vault creation never bypasses its capability decision", async () => {
  const service = new SavingsService(
    {
      clientSavingsVault: { findUnique: () => Promise.resolve(null) },
      wallet: { findFirst: () => Promise.resolve(source) },
    } as never,
    { evaluate: () => Promise.resolve({ ...allowed, newOperationsEnabled: false }) } as never,
    {} as never,
  );
  await assert.rejects(
    service.create("user-a", {
      sourceWalletId: "main-wallet",
      title: "Urgence",
      category: "urgence",
      idempotencyKey: "create-vault-a",
    }),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("a shared vault viewer cannot create a Ledger contribution", async () => {
  let ledgerCalled = false;
  const service = new SavingsService(
    {
      clientSavingsVault: { findFirst: () => Promise.resolve(null) },
      clientSavingsVaultParticipant: { findFirst: () => Promise.resolve(null) },
      wallet: { findFirst: () => Promise.resolve(source) },
    } as never,
    { evaluate: () => Promise.resolve(allowed) } as never,
    {
      postTransactionWithClient: () => {
        ledgerCalled = true;
        return Promise.resolve({ id: "ledger-a", status: "POSTED" });
      },
    } as never,
  );
  await assert.rejects(
    service.fund("viewer-a", "vault-a", {
      walletId: "main-wallet",
      amount: "300",
      idempotencyKey: "viewer-fund-a",
    }),
    /contribution access was not found/,
  );
  assert.equal(ledgerCalled, false);
});

test("a shared vault contributor uses their own active wallet for a Ledger contribution", async () => {
  let posted: Record<string, unknown> | undefined;
  const database = {
    clientSavingsVault: { updateMany: () => Promise.resolve({ count: 1 }) },
    wallet: { findFirst: () => Promise.resolve(source) },
    ledgerEntry: {
      groupBy: () => Promise.resolve([{ direction: "CREDIT", _sum: { amount: 800n } }]),
    },
  };
  const service = new SavingsService(
    {
      clientSavingsVault: { findFirst: () => Promise.resolve(null) },
      ledgerTransaction: { findUnique: () => Promise.resolve(null) },
      clientSavingsVaultParticipant: {
        findFirst: () => Promise.resolve({ role: "CONTRIBUTOR", vault }),
      },
      wallet: { findFirst: () => Promise.resolve(source) },
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { evaluate: () => Promise.resolve(allowed) } as never,
    {
      postTransactionWithClient: (_database: unknown, input: Record<string, unknown>) => {
        posted = input;
        return Promise.resolve({ id: "ledger-a", status: "POSTED" });
      },
    } as never,
  );
  await service.fund("contributor-a", "vault-a", {
    walletId: "main-wallet",
    amount: "300",
    idempotencyKey: "contributor-fund-a",
  });
  assert.equal(posted?.type, "SAVINGS_VAULT_FUND");
});

test("creation surfaces rolled-back Prisma and driver serialization conflicts as safe 409 responses", async () => {
  for (const shape of [
    { code: "P2034" },
    { cause: { kind: "TransactionWriteConflict", originalCode: "40001" } },
  ]) {
    const error = Object.assign(new Error("Transaction rolled back"), shape);
    let attempts = 0;
    const service = new SavingsService(
      {
        clientSavingsVault: { findUnique: () => Promise.resolve(null) },
        wallet: { findFirst: () => Promise.resolve(source) },
        $transaction: () => {
          attempts++;
          return Promise.reject(error);
        },
      } as never,
      { evaluate: () => Promise.resolve(allowed) } as never,
      {} as never,
    );
    await assert.rejects(
      service.create("user-a", {
        sourceWalletId: "main-wallet",
        title: "Urgence",
        category: "urgence",
        idempotencyKey: "create-vault-conflict",
      }),
      (caught: unknown) => caught instanceof ConflictException && caught.getStatus() === 409,
    );
    assert.equal(attempts, 1);
  }
});
