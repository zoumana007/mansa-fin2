import assert from "node:assert/strict";
import test from "node:test";
import {
  exactMinorAmount,
  parseExactMinorAmount,
  addExactMinorAmounts,
  subtractExactMinorAmounts,
  sumExactMinorAmounts,
  exactMinorUnits,
  decomposeExactMinorAmount,
  assertExactMinorBalanced,
} from "../src/ledger/exact-minor-amount.js";
import {
  calculateExactTontineEntitlements,
  calculateTontinePayout,
} from "../src/tontine/tontine-payout-policy.js";

const free = {
  fixedFeeAmount: 0n,
  variableFeeBps: 0,
  minimumFeeAmount: null,
  maximumFeeAmount: null,
  taxBps: 0,
  mansaCommissionBps: 0,
  merchantCommissionBps: 0,
  partnerCommissionBps: 0,
};
const recipients = (shares: number[]) =>
  shares.map((allocationBps, index) => ({
    memberId: `m${String(index)}`,
    userId: `u${String(index)}`,
    walletId: `w${String(index)}`,
    accountId: `a${String(index)}`,
    allocationBps,
  }));

void test("101 at 50/50 retains 50.5 each without assigning a unit to a different owner", () => {
  const result = calculateExactTontineEntitlements(101n, free, recipients([5000, 5000]));
  assert.deepEqual(
    result.allocations.map((item) => item.entitlement),
    [exactMinorAmount(101n, 2n), exactMinorAmount(101n, 2n)],
  );
  assert.deepEqual(
    sumExactMinorAmounts(result.allocations.map((item) => item.entitlement)),
    exactMinorAmount(101n),
  );
  assert.throws(() => calculateTontinePayout(101n, free, recipients([5000, 5000])), /exactly/);
});
void test("fractions accumulate exactly and decomposition never authorizes or discards the residual", () => {
  const half = exactMinorAmount(1n, 2n);
  assert.equal(exactMinorUnits(addExactMinorAmounts(half, half)), "1");
  assert.deepEqual(decomposeExactMinorAmount(exactMinorAmount(101n, 2n)), {
    wholeMinorUnits: "50",
    fraction: half,
  });
  assert.throws(() => exactMinorUnits(half), /exactly/);
  assert.deepEqual(
    subtractExactMinorAmounts(exactMinorAmount(0n), half),
    exactMinorAmount(-1n, 2n),
  );
  assert.throws(() => decomposeExactMinorAmount(exactMinorAmount(-1n, 2n)));
  // Arithmetic capability only: no new equal-thirds Tontine rule is activated.
  assert.equal(
    exactMinorUnits(
      sumExactMinorAmounts(Array.from({ length: 3 }, () => exactMinorAmount(1n, 3n))),
    ),
    "1",
  );
});
void test("canonical JSON round trips without floating point, alternate encodings or unbounded input", () => {
  assert.deepEqual(exactMinorAmount(2n, 4n), exactMinorAmount(1n, 2n));
  assert.deepEqual(exactMinorAmount(0n, 999n), exactMinorAmount(0n));
  const value = exactMinorAmount(9223372036854775807n * 3333n, 10000n);
  assert.deepEqual(parseExactMinorAmount(JSON.parse(JSON.stringify(value))), value);
  assert.ok(Object.isFrozen(value));
  for (const bad of [
    null,
    [],
    "0",
    { ...value, version: 2 },
    { ...value, unit: "MAJOR_UNIT" },
    { ...value, numerator: "01" },
    { ...value, numerator: "-0" },
    { ...value, numerator: 0.5 },
    { ...value, numerator: "1e3" },
    { ...value, denominator: "0" },
    { ...value, denominator: "-1" },
    { ...value, numerator: "2", denominator: "4" },
    { ...value, extra: true },
    { ...value, numerator: "9".repeat(79) },
    { ...value, denominator: "9".repeat(79) },
  ])
    assert.throws(() => parseExactMinorAmount(bad));
  assert.throws(() => exactMinorAmount(1n, 0n));
  assert.throws(() => exactMinorAmount(1n, -1n));
  assert.throws(() => exactMinorAmount(10n ** 79n), /capacity/);
  assert.throws(
    () => addExactMinorAmounts(exactMinorAmount(BigInt("9".repeat(78))), exactMinorAmount(1n)),
    /capacity/,
  );
});
void test("exact entry balancing forbids mixed currencies and unequal rights even when whole-unit floors match", () => {
  const debit = {
    direction: "DEBIT" as const,
    currencyCode: "XOF",
    amount: exactMinorAmount(101n),
  };
  const credit = {
    direction: "CREDIT" as const,
    currencyCode: "XOF",
    amount: exactMinorAmount(101n, 2n),
  };
  assert.doesNotThrow(() => {
    assertExactMinorBalanced([debit, credit, credit]);
  });
  for (const entries of [
    [debit],
    [debit, credit],
    [debit, credit, { ...credit, currencyCode: "EUR" }],
    [debit, credit, { ...credit, amount: exactMinorAmount(50n) }],
    [debit, { ...credit, amount: exactMinorAmount(0n) }],
  ])
    assert.throws(() => {
      assertExactMinorBalanced(entries);
    });
});
void test("contractual basis points conserve every fractional entitlement, including above Number precision", () => {
  for (const net of [
    ...Array.from({ length: 200 }, (_, i) => BigInt(i + 1)),
    9007199254740993n,
    9223372036854775807n,
  ]) {
    for (const bps of [[5000, 5000], [3333, 3333, 3334], [10000]]) {
      const result = calculateExactTontineEntitlements(net, free, recipients(bps));
      assert.deepEqual(
        sumExactMinorAmounts(result.allocations.map((item) => item.entitlement)),
        exactMinorAmount(net),
      );
      for (const item of result.allocations)
        assert.equal(
          BigInt(item.entitlement.numerator) * 10000n,
          net * BigInt(item.allocationBps) * BigInt(item.entitlement.denominator),
        );
    }
  }
});
