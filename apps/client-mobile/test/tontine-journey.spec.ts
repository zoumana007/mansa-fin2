import assert from "node:assert/strict";
import test from "node:test";
import {
  contributionAction,
  createTontineActionGate,
  tontineCollectionProgress,
  tontineDate,
  tontineLabel,
  verifyTontineConfirmation,
  loadTontineJourney,
} from "../src/services/tontine-journey";

void test("detail loads all six authenticated resources before completing", async () => {
  const calls: string[] = [];
  const pending: (() => void)[] = [];
  const fetcher: typeof fetch = (input, init) => {
    calls.push(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer test-token");
    return new Promise<Response>((resolve) => {
      pending.push(() => {
        resolve(new Response(JSON.stringify([]), { status: 200 }));
      });
    });
  };
  const load = loadTontineJourney(
    { apiBaseUrl: "https://api.example.test", accessToken: "test-token", payerWalletId: "wallet" },
    "tnt",
    fetcher,
  );
  assert.equal(calls.length, 6);
  assert.equal(new Set(calls).size, 6);
  assert.ok(calls.some((url) => url.endsWith("/contributions/me")));
  for (const resolve of pending) resolve();
  assert.equal(Object.keys(await load).length, 6);
});
void test("a failed detail resource is not replaced with fabricated data", async () => {
  const fetcher: typeof fetch = () => Promise.resolve(new Response("{}", { status: 503 }));
  await assert.rejects(
    loadTontineJourney(
      {
        apiBaseUrl: "https://api.example.test",
        accessToken: "test-token",
        payerWalletId: "wallet",
      },
      "tnt",
      fetcher,
    ),
  );
});

void test("contribution actions require an active group and connectivity", () => {
  for (const status of ["EXPECTED", "LATE", "GRACE_PERIOD"])
    assert.equal(contributionAction(status, "ACTIVE", true), "quote");
  assert.equal(contributionAction("INITIATED", "ACTIVE", true), "settle");
  for (const status of ["CONFIRMED", "FAILED", "UNKNOWN"])
    assert.equal(contributionAction(status, "ACTIVE", true), null);
  assert.equal(contributionAction("INITIATED", "PAUSED", true), null);
  assert.equal(contributionAction("INITIATED", "ACTIVE", false), null);
});
void test("collection uses exact large integers and bounds invalid amounts", () => {
  assert.equal(tontineCollectionProgress("100000000000000000000", "25000000000000000000"), 25);
  assert.equal(tontineCollectionProgress("10", "20"), 100);
  for (const input of ["0", "-1", "invalid"])
    assert.equal(tontineCollectionProgress(input, "10"), 0);
});
void test("unknown dates and statuses do not leak technical values", () => {
  assert.equal(tontineDate(null), "À définir");
  assert.equal(tontineDate("bad"), "Date indisponible");
  assert.equal(tontineLabel("INTERNAL_UNKNOWN"), "Statut à vérifier");
  assert.equal(tontineLabel("CANCEL_PENDING"), "Annulation en cours");
  assert.equal(tontineLabel("COMPLETING"), "Clôture en cours");
});
void test("financial success requires matching reference, date, status and payout ledger", () => {
  const paid = {
    publicReference: "p",
    status: "PAID",
    paidAt: "2026-10-09T00:00:00Z",
    ledgerTransactionId: "ledger",
  };
  assert.doesNotThrow(() => {
    verifyTontineConfirmation(paid, "p", "PAID");
  });
  for (const value of [
    null,
    {},
    { ...paid, publicReference: "other" },
    { ...paid, status: "APPROVED" },
    { ...paid, paidAt: "bad" },
    { ...paid, ledgerTransactionId: "" },
  ])
    assert.throws(() => {
      verifyTontineConfirmation(value, "p", "PAID");
    });
  assert.doesNotThrow(() => {
    verifyTontineConfirmation(
      { publicReference: "c", status: "CONFIRMED", confirmedAt: paid.paidAt },
      "c",
      "CONFIRMED",
    );
  });
});
void test("single flight blocks duplicate actions and unlocks after failure", async () => {
  const gate = createTontineActionGate();
  let finish!: () => void;
  const first = gate(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await assert.rejects(
    gate(() => Promise.resolve(2)),
    /déjà en cours/,
  );
  finish();
  await first;
  await assert.rejects(
    gate(() => Promise.reject(new Error("failure"))),
    /failure/,
  );
  assert.equal(await gate(() => Promise.resolve(3)), 3);
});
