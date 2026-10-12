import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "../src/generated/prisma/client.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";
import { readTontineRefundCommitments } from "../src/tontine/tontine-refund-commitment-reader.js";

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
  return { row, state, run: () => readTontineRefundCommitments(database, rounds, context) };
}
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
