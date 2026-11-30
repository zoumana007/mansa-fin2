import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function fixture() {
  const wallet = {
    id: "wallet",
    ledgerAccountId: "source-ledger",
    ownerUserId: "member",
    status: "ACTIVE",
    type: "MAIN",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
  };
  const contribution = {
    id: "contribution",
    publicReference: "tcn_ref",
    status: "INITIATED",
    idempotencyKey: "key" as string | null,
    sourceWalletId: "wallet" as string | null,
    sourceWallet: wallet,
    amountBase: 10_000n,
    amountDue: 10_030n,
    feeAmount: 20n,
    taxAmount: 10n,
    dueAt: new Date(0),
    confirmedAt: null as Date | null,
    roundId: "round",
    pricingSnapshot: {
      feeAmount: "20",
      taxAmount: "10",
      commissionAmount: "5",
      feeRevenueLedgerAccountId: "fees",
      taxLedgerAccountId: "taxes",
      commissionLedgerAccountId: "commission",
    } as Record<string, unknown> | null,
    tontine: {
      id: "tontine",
      publicReference: "tnt_ref",
      status: "ACTIVE",
      collectionLedgerAccountId: "collection-ledger",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "SANDBOX",
    },
  };
  const calls = { pricing: 0, posts: 0, increments: 0, documents: 0, notifications: 0, audits: 0 };
  const controls = { claimCount: 1, balance: 100_000n, ledgerAvailable: true };
  const posted: unknown[] = [];
  const database = {
    tontineContribution: {
      findFirst: () => Promise.resolve(contribution),
      updateMany: (input: { data: Record<string, unknown> }) => {
        if (controls.claimCount === 1) Object.assign(contribution, input.data);
        return Promise.resolve({ count: controls.claimCount });
      },
      findUniqueOrThrow: () =>
        Promise.resolve({
          publicReference: contribution.publicReference,
          amountDue: contribution.amountDue,
          status: contribution.status,
          dueAt: contribution.dueAt,
          sourceWalletId: contribution.sourceWalletId,
          idempotencyKey: contribution.idempotencyKey,
        }),
    },
    wallet: { findFirst: () => Promise.resolve(wallet) },
    ledgerEntry: {
      groupBy: () => Promise.resolve([{ direction: "CREDIT", _sum: { amount: controls.balance } }]),
    },
    tontineRound: {
      update: () => {
        calls.increments += 1;
        return Promise.resolve({});
      },
    },
    tontineAudit: {
      create: () => {
        calls.audits += 1;
        return Promise.resolve({});
      },
    },
    financialDocument: {
      create: () => {
        calls.documents += 1;
        return Promise.resolve({ id: "document", publicReference: "fnd_ref" });
      },
    },
    financialDocumentAudit: { create: () => Promise.resolve({}) },
  };
  const prisma = {
    $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const service = new TontineService(
    prisma as never,
    {
      createWithClient: () => {
        calls.notifications += 1;
        return Promise.resolve({});
      },
    } as never,
    {
      postTransactionWithClient: (_client: unknown, input: unknown) => {
        calls.posts += 1;
        posted.push(input);
        return Promise.resolve(
          controls.ledgerAvailable ? { id: "ledger-transaction", status: "POSTED" } : null,
        );
      },
    } as never,
  );
  Object.defineProperty(service, "resolveContributionPricing", {
    value: () => {
      calls.pricing += 1;
      return Promise.resolve({
        feeAmount: 20n,
        taxAmount: 10n,
        commissionAmount: 5n,
        feeRevenueLedgerAccountId: "fees",
        taxLedgerAccountId: "taxes",
        commissionLedgerAccountId: "commission",
      });
    },
  });
  return { service, contribution, wallet, calls, controls, posted };
}

void test("initiation persists one pricing snapshot and replays an identical public response", async () => {
  const { service, contribution, calls } = fixture();
  contribution.status = "EXPECTED";
  contribution.idempotencyKey = null;
  contribution.sourceWalletId = null;
  const input = { sourceWalletId: "wallet", idempotencyKey: "new-key" };
  const first = await service.initiateContribution("member", "tcn_ref", input);
  const second = await service.initiateContribution("member", "tcn_ref", input);
  assert.deepEqual(first, second);
  assert.equal(first.amountDue, 10_030n);
  assert.equal(calls.pricing, 1);
  assert.equal(calls.posts, 0);
  assert.equal(calls.audits, 1);
  assert.equal(contribution.status, "INITIATED");
});

void test("an idempotency key cannot replace the source wallet or another initiation", async () => {
  const { service, calls } = fixture();
  await assert.rejects(
    service.initiateContribution("member", "tcn_ref", {
      sourceWalletId: "other-wallet",
      idempotencyKey: "key",
    }),
    /reused with another source wallet/,
  );
  await assert.rejects(
    service.initiateContribution("member", "tcn_ref", {
      sourceWalletId: "wallet",
      idempotencyKey: "other-key",
    }),
    /another idempotency key/,
  );
  assert.equal(calls.pricing, 0);
});

void test("a competing initiation cannot overwrite the first claim", async () => {
  const { service, contribution, controls } = fixture();
  contribution.status = "EXPECTED";
  contribution.idempotencyKey = null;
  controls.claimCount = 0;
  await assert.rejects(
    service.initiateContribution("member", "tcn_ref", {
      sourceWalletId: "wallet",
      idempotencyKey: "new-key",
    }),
    /already claimed/,
  );
  assert.equal(contribution.idempotencyKey, null);
});

void test("settlement conserves stored pricing and cannot confirm twice", async () => {
  const { service, calls, posted } = fixture();
  const first = await service.settleContribution("member", "tcn_ref");
  const second = await service.settleContribution("member", "tcn_ref");
  assert.deepEqual(first, second);
  assert.deepEqual(calls, {
    pricing: 0,
    posts: 1,
    increments: 1,
    documents: 1,
    notifications: 1,
    audits: 1,
  });
  const transaction = posted.at(0) as {
    idempotencyKey: string;
    entries: { direction: string; amount: string }[];
  };
  assert.equal(transaction.idempotencyKey, "tontine:tcn_ref");
  assert.equal(
    transaction.entries
      .filter((entry) => entry.direction === "DEBIT")
      .reduce((sum, entry) => sum + BigInt(entry.amount), 0n),
    10_030n,
  );
  assert.equal(
    transaction.entries
      .filter((entry) => entry.direction === "CREDIT")
      .reduce((sum, entry) => sum + BigInt(entry.amount), 0n),
    10_030n,
  );
  assert.equal("pricingSnapshot" in first, false);
});

void test("paused, suspended, disputed and cancelled groups cannot settle new debits", async () => {
  for (const status of ["PAUSED", "SUSPENDED_RISK", "DISPUTED", "CANCEL_PENDING", "CANCELLED"]) {
    const { service, contribution, calls } = fixture();
    contribution.tontine.status = status;
    await assert.rejects(service.settleContribution("member", "tcn_ref"), /not active/);
    assert.equal(calls.posts, 0);
  }
});

void test("a blocked or foreign source wallet cannot be debited", async () => {
  for (const change of [
    { status: "BLOCKED" },
    { ownerUserId: "other-user" },
    { currencyCode: "EUR" },
    { countryCode: "FR" },
    { environment: "PRODUCTION" },
    { type: "TECHNICAL" },
  ]) {
    const { service, wallet, calls } = fixture();
    Object.assign(wallet, change);
    await assert.rejects(
      service.settleContribution("member", "tcn_ref"),
      /Source wallet is unavailable/,
    );
    assert.equal(calls.posts, 0);
  }
});

void test("missing pricing evidence is blocked instead of repriced at current tariffs", async () => {
  const { service, contribution, calls } = fixture();
  contribution.pricingSnapshot = null;
  await assert.rejects(service.settleContribution("member", "tcn_ref"), /snapshot is unavailable/);
  assert.equal(calls.pricing, 0);
  assert.equal(calls.posts, 0);
});

void test("inconsistent fees, commissions or total amounts cannot reach the ledger", async () => {
  for (const mutate of [
    (contribution: ReturnType<typeof fixture>["contribution"]) => {
      contribution.amountDue = 10_000n;
    },
    (contribution: ReturnType<typeof fixture>["contribution"]) => {
      contribution.feeAmount = 30n;
    },
    (contribution: ReturnType<typeof fixture>["contribution"]) => {
      assert.ok(contribution.pricingSnapshot);
      contribution.pricingSnapshot.commissionAmount = "25";
    },
    (contribution: ReturnType<typeof fixture>["contribution"]) => {
      assert.ok(contribution.pricingSnapshot);
      contribution.pricingSnapshot.taxLedgerAccountId = null;
    },
  ]) {
    const { service, contribution, calls } = fixture();
    mutate(contribution);
    await assert.rejects(
      service.settleContribution("member", "tcn_ref"),
      /pricing evidence is inconsistent/,
    );
    assert.equal(calls.posts, 0);
  }
});

void test("insufficient balance and failed ledger confirmation produce no receipt", async () => {
  const first = fixture();
  first.controls.balance = 0n;
  await assert.rejects(first.service.settleContribution("member", "tcn_ref"), /Insufficient/);
  assert.equal(first.calls.posts, 0);
  const second = fixture();
  second.controls.ledgerAvailable = false;
  await assert.rejects(
    second.service.settleContribution("member", "tcn_ref"),
    /could not be reloaded/,
  );
  assert.equal(second.calls.documents, 0);
  assert.equal(second.calls.increments, 0);
});

void test("a lost confirmation claim cannot increment the collected total or emit another receipt", async () => {
  const { service, controls, calls } = fixture();
  controls.claimCount = 0;
  await assert.rejects(service.settleContribution("member", "tcn_ref"), /already claimed/);
  assert.equal(calls.increments, 0);
  assert.equal(calls.documents, 0);
  assert.equal(calls.notifications, 0);
});
