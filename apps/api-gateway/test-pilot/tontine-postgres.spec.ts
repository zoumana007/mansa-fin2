import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigService } from "@nestjs/config";
import type { Environment } from "../src/config/environment.js";
import { PrismaService } from "../src/database/prisma.service.js";
import { LedgerService } from "../src/ledger/ledger.service.js";
import type { PostLedgerTransactionDto } from "../src/ledger/dto/ledger.dto.js";
import { calculateTontinePayout } from "../src/tontine/tontine-payout-policy.js";
import {
  tontinePayoutLedgerEntries,
  assertTontinePayoutPosting,
} from "../src/tontine/tontine-payout-ledger-entries.js";

void test(
  "Tontine Prisma reads and real Ledger distribution preserve parts, balances, rollback and replay",
  {
    skip: process.env.RUN_TONTINE_PRISMA_INTEGRATION !== "1",
  },
  async (t) => {
    const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
    assert.equal(databaseUrl.protocol, "postgresql:");
    assert.equal(databaseUrl.hostname, "localhost");
    assert.equal(databaseUrl.pathname, "/postgres");
    assert.match(databaseUrl.searchParams.get("host") ?? "", /\/mansa-tontine-pg-[A-Za-z0-9]+$/);
    const prisma = new PrismaService(
      new ConfigService<Environment, true>({ DATABASE_URL: databaseUrl.toString() }),
    );
    t.after(async () => {
      await prisma.$disconnect();
    });
    await Promise.all([
      prisma.tontine.findMany(),
      prisma.tontineRuleVersion.findMany(),
      prisma.tontineMember.findMany(),
      prisma.tontineRound.findMany(),
      prisma.tontineDecision.findMany(),
      prisma.tontineDecisionVote.findMany(),
      prisma.tontineParticipationShare.findMany(),
      prisma.tontineParticipationShareHolder.findMany(),
      prisma.tontineContribution.findMany(),
      prisma.tontinePayout.findMany(),
      prisma.tontineRefundInstruction.findMany(),
      prisma.tontineRefundSettlement.findMany(),
      prisma.tontineDeferredRoundApplication.findMany(),
      prisma.tontineReducedPayoutPreparation.findMany(),
      prisma.tontineReducedPayoutSettlement.findMany(),
    ]);
    const actor = await prisma.user.create({ data: { email: "executor@isolated.mansa.invalid" } });
    const secondUser = await prisma.user.create({
      data: { email: "beneficiary@isolated.mansa.invalid" },
    });
    const ledger = new LedgerService(prisma);
    const createAccount = (reference: string) =>
      prisma.ledgerAccount.create({
        data: {
          publicReference: reference,
          ownerType: "MANSA",
          type: "LIABILITY",
          normalBalance: "CREDIT",
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "SANDBOX",
        },
      });
    const [collection, recipientA, recipientB, fee, commission, tax, funding] = await Promise.all(
      ["collection", "recipient_a", "recipient_b", "fee", "commission", "tax", "funding"].map(
        createAccount,
      ),
    );
    assert.ok(collection && recipientA && recipientB && fee && commission && tax && funding);
    await prisma.ledgerJournal.create({
      data: { code: "TONTINE_TEST", name: "Isolated Tontine test" },
    });
    const base = {
      journalCode: "TONTINE_TEST",
      countryCode: "ML",
      currencyCode: "XOF",
      environment: "SANDBOX",
      source: "ISOLATED_TEST",
      effectiveAt: "2026-01-01T00:00:00.000Z",
      description: "Isolated Tontine distribution",
    };
    await ledger.postTransaction(
      {
        ...base,
        type: "TEST_FUNDING",
        idempotencyKey: "isolated-funding",
        entries: [
          {
            accountId: funding.id,
            direction: "DEBIT",
            amount: "20000",
            label: "Synthetic funding",
          },
          {
            accountId: collection.id,
            direction: "CREDIT",
            amount: "20000",
            label: "Synthetic collection",
          },
        ],
      },
      actor.id,
    );
    const snapshot = {
      version: 1 as const,
      evidenceHash: "a".repeat(64),
      pricingRuleId: "isolated",
      pricingVersion: 1,
      feeAccountId: fee.id,
      commissionAccountId: commission.id,
      taxAccountId: tax.id,
      amounts: calculateTontinePayout(
        15000n,
        {
          fixedFeeAmount: 400n,
          variableFeeBps: 0,
          minimumFeeAmount: null,
          maximumFeeAmount: null,
          taxBps: 1000,
          mansaCommissionBps: 2500,
          merchantCommissionBps: 0,
          partnerCommissionBps: 0,
        },
        [
          {
            memberId: "member_a",
            userId: actor.id,
            walletId: "wallet_a",
            accountId: recipientA.id,
            allocationBps: 7500,
          },
          {
            memberId: "member_b",
            userId: secondUser.id,
            walletId: "wallet_b",
            accountId: recipientB.id,
            allocationBps: 2500,
          },
        ],
      ),
    };
    const input: PostLedgerTransactionDto = {
      ...base,
      type: "TONTINE_PAYOUT",
      businessReference: "tnrpay_isolated",
      idempotencyKey: "isolated-reduced-payout",
      entries: tontinePayoutLedgerEntries(snapshot, collection.id),
    };
    await assert.rejects(
      prisma.$transaction(
        async (database) => {
          await ledger.postTransactionWithClient(database, input, actor.id);
          throw new Error("Injected failure after actual posting");
        },
        { isolationLevel: "Serializable" },
      ),
      /Injected failure/,
    );
    assert.equal(
      await prisma.ledgerTransaction.count({ where: { idempotencyKey: input.idempotencyKey } }),
      0,
    );
    assert.equal((await ledger.getBalance(collection.id)).balance, "20000");
    const paid = await ledger.postTransaction(input, actor.id);
    const replay = await ledger.postTransaction(input, actor.id);
    assert.ok(paid);
    assert.ok(replay);
    assert.equal(paid.id, replay.id);
    assert.equal(
      await prisma.ledgerTransaction.count({ where: { idempotencyKey: input.idempotencyKey } }),
      1,
    );
    const actual = await prisma.ledgerTransaction.findUniqueOrThrow({
      where: { id: paid.id },
      include: { entries: true },
    });
    assertTontinePayoutPosting(snapshot, collection.id, actual, {
      reference: "tnrpay_isolated",
      actor: actor.id,
      paidAt: new Date(base.effectiveAt),
      ...base,
    });
    for (const [account, expected] of [
      [collection, "5000"],
      [recipientA, "10920"],
      [recipientB, "3640"],
      [fee, "300"],
      [commission, "100"],
      [tax, "40"],
    ] as const)
      assert.equal((await ledger.getBalance(account.id)).balance, expected);
    const substituted = structuredClone(input);
    substituted.businessReference = "tnrpay_substituted";
    await assert.rejects(ledger.postTransaction(substituted, actor.id));
  },
);
