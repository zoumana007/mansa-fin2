import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "../src/generated/prisma/client.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";
import { readTontineRefundCommitments } from "../src/tontine/tontine-refund-commitment-reader.js";
import { buildRoundReplan } from "../src/tontine/tontine-round-replan-policy.js";
import { buildReducedPayoutSnapshot } from "../src/tontine/tontine-reduced-payout-policy.js";
import { calculateTontinePayout } from "../src/tontine/tontine-payout-policy.js";
import { tontinePayoutLedgerEntries } from "../src/tontine/tontine-payout-ledger-entries.js";
import { assessTontineFundProtection } from "../src/tontine/tontine-fund-protection.js";

const context = {
  tontineId: "group",
  collectionAccountId: "collection",
  countryCode: "ML",
  environment: "SANDBOX",
  currencyCode: "XOF",
};
const rounds = [1, 2].map((roundNumber) => ({
  roundNumber,
  payoutStatus: "READY",
  confirmedGrossAmount: 20000n,
  expectedGrossAmount: 20000n,
}));
function setup() {
  const snapshot = { version: 1 };
  const row = {
    amount: 5000n,
    reservedByUserId: "operator",
    status: "PAID",
    snapshotHash: payoutSnapshotHash(snapshot),
    reserveAccountId: "reserve",
    instruction: {
      id: "instruction",
      publicReference: "tnrf_test",
      status: "APPROVED",
      amount: 5000n,
      snapshot,
      snapshotHash: payoutSnapshotHash(snapshot),
      tontineId: "group",
      contribution: {
        tontineId: "group",
        ledgerTransactionId: "original",
        round: { tontineId: "group", roundNumber: 1 },
      },
    },
    reserveAccount: {
      ownerType: "TECHNICAL",
      ownerId: "instruction",
      type: "RESERVE",
      subtype: "TONTINE_REFUND_RESERVE",
      normalBalance: "CREDIT",
      countryCode: "ML",
      environment: "SANDBOX",
      currencyCode: "XOF",
    },
    reservationLedgerTransaction: {
      postedAt: new Date(),
      createdByUserId: "operator",
      id: "posting",
      status: "POSTED",
      type: "TONTINE_REFUND_RESERVE",
      businessReference: "tnrf_test",
      parentId: "original",
      countryCode: "ML",
      environment: "SANDBOX",
      currencyCode: "XOF",
      entries: [
        {
          accountId: "collection",
          direction: "DEBIT",
          status: "POSTED",
          amount: 5000n,
          currencyCode: "XOF",
        },
        {
          accountId: "reserve",
          direction: "CREDIT",
          status: "POSTED",
          amount: 5000n,
          currencyCode: "XOF",
        },
      ],
    },
  };
  const state = { available: true, reads: 0 };
  const database = {
    $queryRaw: () => Promise.resolve([{ available: state.available }]),
    tontineRefundSettlement: {
      findMany: (query: { where: { instruction: { tontineId: string } }; take: number }) => {
        state.reads += 1;
        assert.equal(query.where.instruction.tontineId, context.tontineId);
        assert.equal(query.take, 10_001);
        return Promise.resolve([row]);
      },
    },
  } as unknown as Prisma.TransactionClient;
  return {
    row,
    state,
    database,
    run: () => readTontineRefundCommitments(database, rounds, context),
  };
}
void test("a historically refunded paid round requires verified reduced payment and does not block the next funded tour", async () => {
  const plan = buildRoundReplan(
    {
      version: 1,
      roundNumber: 1,
      countryCode: context.countryCode,
      environment: context.environment,
      currencyCode: context.currencyCode,
      originalGross: "20000",
      remainingGross: "15000",
      refundedPrincipal: "5000",
      previousDueAt: "2026-01-01T00:00:00.000Z",
      evidenceHash: "a".repeat(64),
    },
    { mode: "REDUCED_PAYOUT", note: "Montant réduit consenti" },
    new Date(),
  );
  const pricing = {
    version: 1 as const,
    evidenceHash: "b".repeat(64),
    pricingRuleId: "pricing",
    pricingVersion: 1,
    feeAccountId: "fee",
    commissionAccountId: null,
    taxAccountId: null,
    amounts: calculateTontinePayout(
      15000n,
      {
        fixedFeeAmount: 0n,
        variableFeeBps: 0,
        minimumFeeAmount: null,
        maximumFeeAmount: null,
        taxBps: 0,
        mansaCommissionBps: 0,
        merchantCommissionBps: 0,
        partnerCommissionBps: 0,
      },
      [
        {
          memberId: "member",
          userId: "recipient",
          walletId: "wallet",
          accountId: "recipient-account",
          allocationBps: 10000,
        },
      ],
    ),
  };
  const snapshot = buildReducedPayoutSnapshot("tnd_test", plan, pricing, null, [
    "recipient",
    "proposer",
  ]);
  const paidRounds = rounds.map((round) => ({
    ...round,
    payoutStatus: round.roundNumber === 1 ? "PAID" : round.payoutStatus,
  }));
  const base = {
    publicReference: "tnrpay_test",
    preparationSnapshotHash: payoutSnapshotHash(snapshot),
    roundId: "round",
    executedByUserId: "executor",
    paidAt: new Date("2026-01-01"),
    preparation: {
      roundId: "round",
      status: "APPROVED",
      snapshot,
      snapshotHash: payoutSnapshotHash(snapshot),
      preparedByUserId: "maker",
      complianceReviewerId: "compliance",
      fraudReviewerId: "fraud",
      decision: {
        type: "REFUND_ROUND_REPLAN",
        status: "EXECUTED",
        tontineId: "group",
        payload: plan,
      },
    },
    ledgerTransaction: {
      status: "POSTED",
      type: "TONTINE_PAYOUT",
      businessReference: "tnrpay_test",
      createdByUserId: "executor",
      effectiveAt: new Date("2026-01-01"),
      ...context,
      entries: tontinePayoutLedgerEntries(pricing, "collection").map((entry) => ({
        ...entry,
        amount: BigInt(entry.amount),
        status: "POSTED",
        currencyCode: "XOF",
      })),
    },
  };
  for (const fault of [
    "none",
    "missing",
    "unpaid",
    "entries",
    "consent",
    "refund-pending",
  ] as const) {
    const f = setup();
    const payment = structuredClone(base);
    if (fault === "unpaid") payment.ledgerTransaction.status = "PREPARED";
    if (fault === "entries") {
      assert.ok(payment.ledgerTransaction.entries[0]);
      payment.ledgerTransaction.entries[0].amount++;
    }
    if (fault === "consent") payment.preparation.decision.status = "APPROVED";
    if (fault === "refund-pending") f.row.status = "RESERVED";
    Object.assign(f.database, {
      tontineReducedPayoutSettlement: {
        findFirst: () => Promise.resolve(fault === "missing" ? null : payment),
      },
    });
    const run = () => readTontineRefundCommitments(f.database, paidRounds, context);
    if (fault === "none") {
      const projected = await run();
      assert.equal(projected[0]?.confirmedGrossAmount, 15000n);
      assert.equal(assessTontineFundProtection(20000n, projected, 2, 20000n).fundingShortfall, "0");
      assert.equal(paidRounds[0]?.confirmedGrossAmount, 20000n);
    } else await assert.rejects(run(), /evidence|settlement/);
  }
});
void test("legacy schema avoids querying an absent table; migrated schema reconciles original round", async () => {
  const fixture = setup();
  fixture.state.available = false;
  assert.deepEqual(await fixture.run(), rounds);
  assert.equal(fixture.state.reads, 0);
  fixture.state.available = true;
  const result = await fixture.run();
  assert.equal(result[0]?.confirmedGrossAmount, 15000n);
  assert.equal(result[1]?.confirmedGrossAmount, 20000n);
  assert.equal(rounds[0]?.confirmedGrossAmount, 20000n);
});
void test("unapproved, forged, cross-group or redirected reservations cannot release commitments", async () => {
  for (const mutate of [
    (row: ReturnType<typeof setup>["row"]) => {
      row.instruction.status = "PENDING_REVIEW";
    },
    (row: ReturnType<typeof setup>["row"]) => {
      row.instruction.snapshotHash = "forged";
    },
    (row: ReturnType<typeof setup>["row"]) => {
      row.instruction.contribution.round.tontineId = "foreign";
    },
    (row: ReturnType<typeof setup>["row"]) => {
      row.reserveAccount.ownerId = "foreign";
    },
    (row: ReturnType<typeof setup>["row"]) => {
      row.reservationLedgerTransaction.businessReference = "foreign";
    },
  ]) {
    const fixture = setup();
    mutate(fixture.row);
    await assert.rejects(fixture.run());
  }
});
