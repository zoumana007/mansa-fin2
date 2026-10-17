import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateExactLedgerBalance,
  decodeExactLedgerMagnitude,
  encodeExactLedgerMagnitude,
  exactLedgerAggregateAtoms,
  exactLedgerAmountFromAtoms,
  wholeLedgerUnitsFromAtoms,
} from "../src/ledger/exact-ledger-precision.js";
import { exactMinorAmount } from "../src/ledger/exact-minor-amount.js";
import { assertBalanced } from "../src/ledger/ledger-policy.js";

const entry = (
  amount: string,
  fractionalAtoms: number,
  direction: "CREDIT" | "DEBIT" = "CREDIT",
) => ({ amount, fractionalAtoms, direction, currencyCode: "XOF" });

void test("basis-point entitlements round trip exactly without changing the whole minor unit", () => {
  for (const gross of [1n, 101n, 9560n, 9007199254740993n, 9223372036854775807n]) {
    for (const bps of [1n, 3333n, 3334n, 5000n, 9999n, 10000n]) {
      const right = exactMinorAmount(gross * bps, 10000n);
      assert.deepEqual(decodeExactLedgerMagnitude(encodeExactLedgerMagnitude(right)), right);
    }
  }
  assert.deepEqual(encodeExactLedgerMagnitude(exactMinorAmount(101n, 2n)), {
    amount: "50",
    fractionalAtoms: 5000,
  });
  assert.deepEqual(encodeExactLedgerMagnitude(exactMinorAmount(9223372036854775807n)), {
    amount: "9223372036854775807",
    fractionalAtoms: 0,
  });
  assert.ok(Object.isFrozen(encodeExactLedgerMagnitude(exactMinorAmount(0n))));
});

void test("unsupported precision is rejected, never rounded or reassigned", () => {
  for (const value of [exactMinorAmount(1n, 3n), exactMinorAmount(1n, 100000n)])
    assert.throws(() => encodeExactLedgerMagnitude(value), /without loss/);
  assert.throws(() => encodeExactLedgerMagnitude(exactMinorAmount(-1n)), /negative/);
  assert.throws(
    () => encodeExactLedgerMagnitude(exactMinorAmount(9223372036854775808n)),
    /capacity/,
  );
});

void test("encoding preserves each owner's contractual entitlement and total independently of order", () => {
  for (let gross = 1n; gross <= 200n; gross += 1n) {
    for (const shares of [
      [5000n, 5000n],
      [3333n, 3333n, 3334n],
      [1n, 9999n],
    ]) {
      const credits = shares.map((bps) => {
        const right = exactMinorAmount(gross * bps, 10000n);
        const encoded = encodeExactLedgerMagnitude(right);
        assert.deepEqual(decodeExactLedgerMagnitude(encoded), right);
        return { ...encoded, direction: "CREDIT" as const, currencyCode: "XOF" };
      });
      const debit = entry(gross.toString(), 0, "DEBIT");
      assert.deepEqual(
        calculateExactLedgerBalance("CREDIT", "XOF", [debit, ...credits]),
        exactMinorAmount(0n),
      );
      assert.deepEqual(
        calculateExactLedgerBalance("CREDIT", "XOF", [...credits.reverse(), debit]),
        exactMinorAmount(0n),
      );
    }
  }
});

void test("fractional credits accumulate before any whole-unit extraction and survive integral debits", () => {
  assert.deepEqual(
    calculateExactLedgerBalance("CREDIT", "XOF", [entry("0", 5000), entry("0", 5000)]),
    exactMinorAmount(1n),
  );
  assert.deepEqual(
    calculateExactLedgerBalance("CREDIT", "XOF", [
      entry("50", 5000),
      entry("50", 5000),
      entry("100", 0, "DEBIT"),
    ]),
    exactMinorAmount(1n),
  );
  assert.deepEqual(
    calculateExactLedgerBalance("CREDIT", "XOF", [entry("50", 5000), entry("50", 0, "DEBIT")]),
    exactMinorAmount(1n, 2n),
  );
  assert.deepEqual(
    calculateExactLedgerBalance("DEBIT", "XOF", [entry("50", 5000), entry("50", 0, "DEBIT")]),
    exactMinorAmount(-1n, 2n),
  );
  assert.deepEqual(calculateExactLedgerBalance("CREDIT", "XOF", []), exactMinorAmount(0n));
});

void test("large aggregate balances do not overflow entry capacity or JavaScript Number precision", () => {
  const max = 9223372036854775807n;
  assert.deepEqual(
    calculateExactLedgerBalance("CREDIT", "XOF", [
      entry(max.toString(), 9999),
      entry(max.toString(), 1),
    ]),
    exactMinorAmount(max * 2n + 1n),
  );
  const fragments = Array.from({ length: 10000 }, () => entry("0", 1));
  assert.deepEqual(calculateExactLedgerBalance("CREDIT", "XOF", fragments), exactMinorAmount(1n));
});

void test("invalid magnitudes and cross-currency balances fail closed", () => {
  for (const bad of [
    entry("-1", 0),
    entry("01", 0),
    entry("1.5", 0),
    entry("1e3", 0),
    entry("9223372036854775808", 0),
    entry("1", -1),
    entry("1", 10000),
    entry("1", 0.5),
    entry("1", NaN),
    entry("1", Infinity),
  ])
    assert.throws(() => decodeExactLedgerMagnitude(bad));
  assert.throws(() => calculateExactLedgerBalance("CREDIT", "XOF", [entry("0", 0)]), /positive/);
  assert.throws(
    () => calculateExactLedgerBalance("CREDIT", "XOF", [{ ...entry("1", 0), currencyCode: "EUR" }]),
    /context/,
  );
  assert.throws(() => calculateExactLedgerBalance("CREDIT", "xof", []), /context/);
});

void test("aggregate carry is retained before a conservative whole-unit compatibility projection", () => {
  const atoms = exactLedgerAggregateAtoms({ amount: 100n, fractionalAtoms: 15000 });
  assert.deepEqual(exactLedgerAmountFromAtoms(atoms), exactMinorAmount(203n, 2n));
  assert.equal(wholeLedgerUnitsFromAtoms(atoms), 101n);
  assert.equal(wholeLedgerUnitsFromAtoms(-1n), -1n);
  assert.equal(wholeLedgerUnitsFromAtoms(-10000n), -1n);
  assert.equal(exactLedgerAggregateAtoms(), 0n);
  assert.equal(exactLedgerAggregateAtoms({ amount: 50n }), 500000n);
  for (const fractionalAtoms of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => exactLedgerAggregateAtoms({ amount: 0n, fractionalAtoms }), /Unsafe/);
});

void test("posting precision is explicit and exact: legacy writes cannot silently carry fractions", () => {
  const halves = [entry("101", 0, "DEBIT"), entry("50", 5000), entry("50", 5000)];
  assert.throws(() => {
    assertBalanced(halves);
  }, /version 2/);
  assert.doesNotThrow(() => {
    assertBalanced(halves, 2);
  });
  assert.doesNotThrow(() => {
    assertBalanced([entry("0", 1, "DEBIT"), entry("0", 1)], 2);
  });
  assert.throws(() => {
    assertBalanced([entry("50", 5000, "DEBIT"), entry("50", 4999)], 2);
  }, /not balanced/);
  assert.throws(() => {
    assertBalanced(halves, 3);
  }, /precision version/);
  assert.throws(() => {
    assertBalanced([entry("0", 0, "DEBIT"), entry("0", 0)], 2);
  }, /positive/);
  assert.throws(() => {
    assertBalanced([
      { ...entry("1", 0), direction: "INVALID" as "CREDIT" },
      entry("1", 0, "DEBIT"),
    ]);
  }, /direction/);
  assert.throws(() => {
    assertBalanced([entry("9223372036854775808", 0, "DEBIT"), entry("9223372036854775808", 0)]);
  }, /magnitude/);
});
