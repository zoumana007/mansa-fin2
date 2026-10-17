import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ledgerBalanceAtoms,
  wholeLedgerBalance,
  exactLedgerBalance,
  hasSufficientExactLedgerBalance,
  ledgerBalanceSum,
} from "../src/ledger/ledger-balance.js";
import { exactMinorAmount } from "../src/ledger/exact-minor-amount.js";
import { isPostedLedgerResult } from "../src/ledger/ledger-policy.js";
import {
  isSerializationConflict,
  withSerializationRetry,
} from "../src/database/serialization-retry.js";

const row = (direction: string, amount: bigint, fractionalAtoms = 0) => ({
  direction,
  _sum: { amount, fractionalAtoms },
});

void test("business callers require a real posted result before confirming a financial action", () => {
  assert.equal(isPostedLedgerResult({ id: "posting-id", status: "POSTED" }), true);
  for (const bad of [
    null,
    undefined,
    {},
    { id: "posting-id" },
    { id: "posting-id", status: "PREPARED" },
    { id: "", status: "POSTED" },
    { id: 1, status: "POSTED" },
  ])
    assert.equal(isPostedLedgerResult(bad), false);
});

void test("spendable checks net all fractional credits and debits before testing whole-rail amounts", () => {
  assert.deepEqual(ledgerBalanceSum, { amount: true, fractionalAtoms: true });
  const carried = [row("CREDIT", 0n, 10000)];
  assert.equal(hasSufficientExactLedgerBalance(carried, 1n), true);
  assert.equal(hasSufficientExactLedgerBalance(carried, 2n), false);
  assert.equal(hasSufficientExactLedgerBalance([row("CREDIT", 0n, 5000)], 1n), false);
  const net = [row("CREDIT", 100n, 10000), row("DEBIT", 100n, 5000)];
  assert.deepEqual(exactLedgerBalance(net), exactMinorAmount(1n, 2n));
  assert.equal(wholeLedgerBalance(net), 0n);
  assert.equal(hasSufficientExactLedgerBalance(net, 1n), false);
  assert.equal(wholeLedgerBalance(net, "DEBIT"), -1n);
  assert.equal(ledgerBalanceAtoms(net, "DEBIT"), -5000n);
});

void test("exact affordability preserves the existing whole-unit policy over hundreds of mixed balances", () => {
  for (let credits = 0n; credits < 100n; credits++) {
    for (const fractional of [0, 1, 4999, 5000, 9999, 10000, 15000, 20001]) {
      const groups = [row("CREDIT", credits, fractional), row("DEBIT", 20n, 7777)];
      const expectedAtoms = (credits - 20n) * 10000n + BigInt(fractional) - 7777n;
      assert.equal(ledgerBalanceAtoms(groups), expectedAtoms);
      for (const due of [0n, 1n, 2n, 19n, 20n, 21n, 100n])
        assert.equal(
          hasSufficientExactLedgerBalance(groups, due),
          due > 0n && expectedAtoms >= due * 10000n,
        );
    }
  }
  const huge = [row("CREDIT", 9223372036854775807n, 10000)];
  assert.equal(hasSufficientExactLedgerBalance(huge, 9223372036854775808n), true);
});

void test("malformed aggregates, unsafe fractions and duplicate directions fail closed", () => {
  assert.equal(wholeLedgerBalance([]), 0n);
  assert.equal(hasSufficientExactLedgerBalance([], 1n), false);
  assert.equal(hasSufficientExactLedgerBalance([], -1n), false);
  for (const bad of [
    [row("INVALID", 1n)],
    [row("CREDIT", 1n), row("CREDIT", 2n)],
    [row("CREDIT", -1n)],
    [row("CREDIT", 1n, -1)],
    [row("CREDIT", 1n, Number.MAX_SAFE_INTEGER + 1)],
  ])
    assert.throws(() => {
      ledgerBalanceAtoms(bad);
    });
});

void test("only recognized rollback serialization conflicts can trigger bounded retries", async () => {
  const adapter = new Error("Rolled back serialization conflict", {
    cause: { kind: "TransactionWriteConflict", originalCode: "40001" },
  });
  assert.equal(isSerializationConflict(adapter), true);
  assert.equal(isSerializationConflict({ code: "P2034" }), true);
  for (const bad of [
    null,
    "40001",
    { cause: { originalCode: "40001" } },
    { cause: { kind: "TransactionWriteConflict", originalCode: "23505" } },
    { code: "P2002" },
    new Error("provider error"),
  ])
    assert.equal(isSerializationConflict(bad), false);
  let attempts = 0;
  assert.equal(
    await withSerializationRetry(() => {
      attempts++;
      return attempts < 3 ? Promise.reject(adapter) : Promise.resolve("committed");
    }),
    "committed",
  );
  assert.equal(attempts, 3);
  attempts = 0;
  await assert.rejects(
    withSerializationRetry(() => {
      attempts++;
      return Promise.reject(adapter);
    }),
  );
  assert.equal(attempts, 3);
});
