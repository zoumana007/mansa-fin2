import assert from "node:assert/strict";
import test from "node:test";
import { projectTontineRefundCommitments } from "../apps/api-gateway/src/tontine/tontine-refund-commitments.ts";

const context = {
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
const evidence = () => ({
  instructionId: "instruction",
  refundReference: "instruction",
  roundNumber: 1,
  amount: 5000n,
  status: "PAID",
  originalTransactionId: "original",
  reserveAccountId: "reserve",
  reservation: {
    id: "posting",
    status: "POSTED",
    type: "TONTINE_REFUND_RESERVE",
    businessReference: "instruction",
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
});
void test("reserve and paid release only original round once without mutating history", () => {
  for (const status of ["RESERVED", "PAID"]) {
    const result = projectTontineRefundCommitments(rounds, [{ ...evidence(), status }], context);
    assert.ok(result[0]);
    assert.ok(result[1]);
    assert.ok(rounds[0]);
    assert.equal(result[0].confirmedGrossAmount, 15000n);
    assert.equal(result[1].confirmedGrossAmount, 20000n);
    assert.equal(result[0].expectedGrossAmount, 20000n);
    assert.equal(rounds[0].confirmedGrossAmount, 20000n);
  }
});
void test("duplicate, unposted, cross-context and unbalanced evidence fail closed", () => {
  assert.throws(() => projectTontineRefundCommitments(rounds, [evidence(), evidence()], context));
  /** @type {((row: ReturnType<typeof evidence>) => void)[]} */
  const mutations = [
    (row) => {
      row.reservation.status = "PREPARED";
    },
    (row) => {
      row.reservation.environment = "PRODUCTION";
    },
    (row) => {
      row.reservation.countryCode = "FR";
    },
    (row) => {
      assert.ok(row.reservation.entries[0]);
      row.reservation.entries[0].amount = 4999n;
    },
    (row) => {
      assert.ok(row.reservation.entries[1]);
      row.reservation.entries[1].accountId = "another-round";
    },
    (row) => {
      row.reservation.parentId = "another-payment";
    },
    (row) => {
      row.roundNumber = 3;
    },
    (row) => {
      row.status = "REJECTED";
    },
  ];
  for (const mutate of mutations) {
    const row = evidence();
    mutate(row);
    assert.throws(() => projectTontineRefundCommitments(rounds, [row], context));
  }
});
void test("over-release and already distributed rounds require reconciliation", () => {
  const row = evidence();
  row.amount = 20001n;
  row.reservation.entries.forEach((entry) => {
    entry.amount = row.amount;
  });
  assert.throws(() => projectTontineRefundCommitments(rounds, [row], context));
  assert.throws(() =>
    projectTontineRefundCommitments(
      rounds.map((round) => ({ ...round, payoutStatus: "PAID" })),
      [evidence()],
      context,
    ),
  );
  assert.deepEqual(projectTontineRefundCommitments(rounds, [], context), rounds);
});
