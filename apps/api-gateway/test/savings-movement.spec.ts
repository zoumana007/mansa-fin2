import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedSavingsMovementReplay,
  savingsMovementPosting,
} from "../src/savings/savings-movement.js";
import { ledgerPostingRequestHash } from "../src/ledger/ledger.service.js";
const wallet = {
  ledgerAccountId: "savings",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "SANDBOX",
};
const vault = { id: "vault", wallet };
const other = { ...wallet, ledgerAccountId: "main" };
const expected = savingsMovementPosting(
  vault,
  other,
  9007199254740993n,
  "key",
  "SAVINGS_VAULT_FUND",
  "Alimentation du coffre",
  false,
  new Date("2026-01-31T12:34:56.789Z"),
);
const evidence = () => ({
  id: "ledger",
  status: "POSTED",
  createdByUserId: "owner",
  requestHash: ledgerPostingRequestHash(expected),
  type: expected.type,
  businessReference: vault.id,
  ...wallet,
  source: "savings-service",
  precisionVersion: 1,
  effectiveAt: new Date(expected.effectiveAt),
  postedAt: new Date(expected.effectiveAt),
  idempotencyKey: expected.idempotencyKey,
  description: expected.description,
  correlationId: vault.id,
  journal: { code: "GENERAL" },
  entries: expected.entries.map((entry, index) => ({
    accountId: entry.accountId,
    direction: entry.direction,
    amount: BigInt(entry.amount),
    fractionalAtoms: 0,
    status: "POSTED",
    currencyCode: "XOF",
    sequence: index + 1,
  })),
});
void test("replay uses frozen effectiveAt and verifies actual exact entries against the original contract", () => {
  assert.deepEqual(confirmedSavingsMovementReplay(evidence(), expected, "owner"), {
    id: "ledger",
    status: "POSTED",
  });
  for (const changed of [
    { ...expected, effectiveAt: "2026-02-01T12:34:56.789Z" },
    { ...expected, businessReference: "foreign" },
    { ...expected, entries: expected.entries.map((entry) => ({ ...entry, amount: "1" })) },
  ])
    assert.throws(() => confirmedSavingsMovementReplay(evidence(), changed, "owner"));
});
void test("a key alone never proves a committed movement with correct ownership and no residual fraction", () => {
  for (const changed of [
    { status: "PREPARED" },
    { postedAt: null },
    { journal: { code: "OTHER" } },
    { description: "changed" },
    { idempotencyKey: "foreign" },
    { createdByUserId: "other" },
    { environment: "PRODUCTION" },
    { precisionVersion: 2 },
    { requestHash: "a".repeat(64) },
    { source: "other" },
    { entries: [] },
  ])
    assert.throws(() =>
      confirmedSavingsMovementReplay({ ...evidence(), ...changed }, expected, "owner"),
    );
  for (const changed of [
    { amount: 1n },
    { fractionalAtoms: 1 },
    { status: "PENDING" },
    { accountId: "foreign" },
    { currencyCode: "EUR" },
    { direction: "CREDIT" },
  ]) {
    const saved = evidence();
    const first = saved.entries[0];
    assert.ok(first);
    Object.assign(first, changed);
    assert.throws(() => confirmedSavingsMovementReplay(saved, expected, "owner"));
  }
});
