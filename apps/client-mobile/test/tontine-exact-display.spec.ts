import assert from "node:assert/strict";
import test from "node:test";
import { formatMinorAmount } from "../../../packages/mobile-ui/src/money";
import {
  parseClientPayoutHistory,
  parseClientPayoutReceipt,
} from "../src/api/tontine-exact-display";

void test("exact mobile amounts remain lossless without Intl BigInt support", () => {
  assert.equal(formatMinorAmount("50", "XOF", 5000), "50,5 XOF");
  assert.equal(formatMinorAmount("0", "XOF", 1), "0,0001 XOF");
  assert.equal(formatMinorAmount("50", "EUR", 5000), "0,505 EUR");
  assert.equal(formatMinorAmount("50", "KWD", 1), "0,0500001 KWD");
  assert.equal(formatMinorAmount("9007199254740993", "XOF", 5000), "9 007 199 254 740 993,5 XOF");
  assert.equal(formatMinorAmount("50", "EUR"), "0,50 EUR");
  for (const invalid of [-1, 10000, 0.1, NaN])
    assert.throws(() => formatMinorAmount("50", "XOF", invalid));
});
const receipt = {
  publicReference: "fnd_test",
  currencyCode: "XOF",
  sourceSnapshot: {
    tontineReference: "tnt_test",
    roundNumber: 1,
    grossAmount: "101",
    feeAmount: "0",
    taxAmount: "0",
    netAmount: "101",
    amountReceived: "50",
    allocationBps: 5000,
    allocationPolicy: "EXACT_FRACTIONAL_V1",
    amountReceivedFractionalAtoms: 5000,
  },
};
void test("mobile receipt rejects missing, altered or downgraded fractions before rendering", () => {
  assert.equal(
    parseClientPayoutReceipt(receipt, "tnt_test", 1).sourceSnapshot.amountReceivedFractionalAtoms,
    5000,
  );
  for (const patch of [
    { amountReceivedFractionalAtoms: undefined },
    { amountReceivedFractionalAtoms: 4999 },
    { allocationPolicy: undefined },
  ]) {
    assert.throws(() =>
      parseClientPayoutReceipt(
        { ...receipt, sourceSnapshot: { ...receipt.sourceSnapshot, ...patch } },
        "tnt_test",
        1,
      ),
    );
  }
  assert.throws(() => parseClientPayoutReceipt(receipt, "tnt_other", 1));
  assert.throws(() => parseClientPayoutReceipt(receipt, "tnt_test", 2));
});
void test("mobile history retains all fractions and rejects mixed precision or incomplete shares", () => {
  const history = [
    {
      amounts: {
        net: "1",
        allocations: ["a", "b"].map((memberId) => ({
          memberId,
          allocationBps: 5000,
          amount: "0",
          fractionalAtoms: 5000,
        })),
      },
    },
  ];
  assert.equal(parseClientPayoutHistory(history)[0]?.amounts.allocations[0]?.fractionalAtoms, 5000);
  const changed = structuredClone(history);
  const first = changed[0]?.amounts.allocations[0];
  assert.ok(first);
  first.fractionalAtoms = 4999;
  assert.throws(() => parseClientPayoutHistory(changed));
  const missing = [
    {
      allocationPolicy: "EXACT_FRACTIONAL_V1",
      amounts: {
        net: "1",
        allocations: ["a", "b"].map((memberId) => ({ memberId, allocationBps: 5000, amount: "0" })),
      },
    },
  ];
  assert.throws(() => parseClientPayoutHistory(missing));
});
