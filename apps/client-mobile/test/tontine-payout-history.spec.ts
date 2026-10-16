import assert from "node:assert/strict";
import test from "node:test";
import type { ClientTontinePayout } from "../src/api/tontines";
import { assertTontinePayout, currentTontinePayouts } from "../src/services/tontine-payout-history";
import { loadTontineJourney } from "../src/services/tontine-journey";

function fixture(): ClientTontinePayout {
  return {
    publicReference: "tnpay_original",
    roundNumber: 1,
    status: "APPROVED",
    createdAt: "2026-10-16T10:00:00.000Z",
    paidAt: null,
    ledgerTransactionId: null,
    amounts: {
      gross: "20000",
      fee: "400",
      tax: "40",
      net: "19560",
      allocations: [
        { memberId: "a", allocationBps: 3333, amount: "6519" },
        { memberId: "b", allocationBps: 6667, amount: "13041" },
      ],
    },
  };
}
function reduced(): ClientTontinePayout {
  return {
    ...fixture(),
    publicReference: "tnrpay_reduced",
    status: "PAID",
    paidAt: "2026-10-16T10:01:00.000Z",
    ledgerTransactionId: "ledger-reduced",
    amounts: {
      gross: "15000",
      fee: "400",
      tax: "40",
      net: "14560",
      allocations: [
        { memberId: "a", allocationBps: 3333, amount: "4853" },
        { memberId: "b", allocationBps: 6667, amount: "9707" },
      ],
    },
  };
}
function allocation(p: ClientTontinePayout, index: number) {
  const row = p.amounts.allocations[index];
  assert.ok(row);
  return row;
}
void test("paid reduced evidence wins over its original preparation regardless of history order", () => {
  const original = fixture(),
    paid = reduced();
  for (const rows of [
    [original, paid],
    [paid, original],
  ]) {
    const before = structuredClone(rows);
    assert.deepEqual(currentTontinePayouts(rows), [paid]);
    assert.deepEqual(rows, before);
  }
});
void test("duplicate, competing or unconfirmed paid evidence is never guessed", () => {
  const original = fixture(),
    paid = reduced();
  for (const rows of [
    null,
    {},
    [original, original],
    [paid, { ...paid, publicReference: "other" }],
    [original, { ...original, publicReference: "other" }],
    [{ ...paid, ledgerTransactionId: null }],
    [{ ...paid, paidAt: "bad" }],
    [{ ...paid, ledgerTransactionId: "" }],
  ])
    assert.throws(() => currentTontinePayouts(rows));
});
void test("malformed or unbalanced public amounts cannot reach the payment view", () => {
  for (const mutate of [
    (p: ClientTontinePayout) => {
      p.amounts.net = "1";
    },
    (p: ClientTontinePayout) => {
      p.amounts.fee = "0400";
    },
    (p: ClientTontinePayout) => {
      p.amounts.tax = "-40";
    },
    (p: ClientTontinePayout) => {
      allocation(p, 0).amount = "6520";
    },
    (p: ClientTontinePayout) => {
      allocation(p, 0).allocationBps = 3333.5;
    },
    (p: ClientTontinePayout) => {
      allocation(p, 1).memberId = "a";
    },
    (p: ClientTontinePayout) => {
      allocation(p, 1).allocationBps = 6000;
    },
    (p: ClientTontinePayout) => {
      p.amounts.allocations = [];
    },
    (p: ClientTontinePayout) => {
      p.amounts.gross = "9223372036854775808";
    },
    (p: ClientTontinePayout) => {
      p.roundNumber = 0;
    },
  ]) {
    const p = fixture();
    mutate(p);
    assert.throws(() => {
      assertTontinePayout(p);
    });
  }
});
void test("legacy exact and rounded credits retain integer precision without client-side repricing", () => {
  assert.doesNotThrow(() => {
    assertTontinePayout(fixture());
  });
  assert.doesNotThrow(() => {
    assertTontinePayout(reduced());
  });
  const p = fixture();
  p.amounts = {
    gross: "9223372036854775807",
    fee: "0",
    tax: "0",
    net: "9223372036854775807",
    allocations: [{ memberId: "a", allocationBps: 10000, amount: "9223372036854775807" }],
  };
  assert.doesNotThrow(() => {
    assertTontinePayout(p);
  });
  assert.deepEqual(currentTontinePayouts([]), []);
});
void test("different rounds remain independent and the journey uses verified payment projection", async () => {
  const original = fixture(),
    paid = reduced(),
    later = { ...fixture(), publicReference: "tnpay_next", roundNumber: 2 };
  const fetcher: typeof fetch = (input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return Promise.resolve(
      new Response(JSON.stringify(url.endsWith("/payouts") ? [original, later, paid] : []), {
        status: 200,
      }),
    );
  };
  const journey = await loadTontineJourney(
    { apiBaseUrl: "https://api.example.test", accessToken: "token", payerWalletId: "wallet" },
    "tnt_test",
    fetcher,
  );
  assert.deepEqual(journey.payouts, [paid, later]);
  const failing: typeof fetch = (input) =>
    Promise.resolve(
      new Response(
        JSON.stringify(
          (typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url
          ).endsWith("/payouts")
            ? [paid, paid]
            : [],
        ),
        {
          status: 200,
        },
      ),
    );
  await assert.rejects(
    loadTontineJourney(
      { apiBaseUrl: "https://api.example.test", accessToken: "token", payerWalletId: "wallet" },
      "tnt_test",
      failing,
    ),
  );
});
