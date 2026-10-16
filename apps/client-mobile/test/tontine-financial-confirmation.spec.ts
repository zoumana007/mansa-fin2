import assert from "node:assert/strict";
import test from "node:test";
import type {
  ClientTontineDetail,
  ClientTontineContributionScheduleItem,
  ClientTontineContributionQuote,
  ClientTontinePayout,
} from "../src/api/tontines";
import {
  loadTontineContributionContext,
  prepareTontineContribution,
  confirmTontineContribution,
  confirmTontineDistribution,
} from "../src/services/tontine-financial-confirmation";

const session = {
  apiBaseUrl: "https://api.example.test",
  accessToken: "token",
  payerWalletId: "wallet",
};
const reference = "tnt_test";
function setup() {
  const group = {
    publicReference: reference,
    status: "ACTIVE",
    currencyCode: "XOF",
  } as ClientTontineDetail;
  const record: ClientTontineContributionScheduleItem = {
    publicReference: "tnc_test",
    status: "EXPECTED",
    amountBase: "10000",
    feeAmount: "0",
    taxAmount: "0",
    amountDue: "10000",
    dueAt: "2026-10-15T00:00:00Z",
    confirmedAt: null,
    sourceWalletId: null,
    round: { roundNumber: 1, opensAt: "2026-10-14T00:00:00Z", payoutStatus: "NOT_READY" },
  };
  const quote: ClientTontineContributionQuote = {
    contributionReference: record.publicReference,
    sourceWalletId: "wallet",
    currencyCode: "XOF",
    dueAt: record.dueAt,
    amountBase: "10000",
    feeAmount: "100",
    taxAmount: "20",
    totalAmount: "10120",
    paymentMethod: "MANSA_INTERNAL_TRANSFER",
    feeBreakdownAvailable: true,
    requiresExplicitConfirmation: true,
  };
  const payout: ClientTontinePayout = {
    publicReference: "tnpay_test",
    status: "APPROVED",
    paidAt: null,
    ledgerTransactionId: null,
    roundNumber: 1,
    createdAt: record.dueAt,
    amounts: {
      gross: "20000",
      fee: "100",
      tax: "20",
      net: "19880",
      allocations: [
        { memberId: "a", allocationBps: 7500, amount: "14910" },
        { memberId: "b", allocationBps: 2500, amount: "4970" },
      ],
    },
  };
  const calls: string[] = [];
  const client = {
    detail: () => Promise.resolve(structuredClone(group)),
    schedule: () => Promise.resolve([structuredClone(record)]),
    quote: () => {
      calls.push("quote");
      return Promise.resolve(structuredClone(quote));
    },
    initiate: (
      _session: typeof session,
      _ref: string,
      input: { idempotencyKey: string; sourceWalletId: string },
    ) => {
      calls.push(`initiate:${input.idempotencyKey}`);
      Object.assign(record, {
        status: "INITIATED",
        sourceWalletId: input.sourceWalletId,
        amountDue: quote.totalAmount,
        feeAmount: quote.feeAmount,
        taxAmount: quote.taxAmount,
      });
      return Promise.resolve({
        publicReference: record.publicReference,
        status: "INITIATED" as const,
        amountDue: record.amountDue,
        dueAt: record.dueAt,
        sourceWalletId: record.sourceWalletId,
        idempotencyKey: input.idempotencyKey,
      });
    },
    settle: () => {
      calls.push("settle");
      return Promise.resolve({
        publicReference: record.publicReference,
        status: "CONFIRMED" as const,
        amountDue: record.amountDue,
        confirmedAt: record.dueAt,
      });
    },
    payouts: () => Promise.resolve([structuredClone(payout)]),
    execute: () => {
      calls.push("execute");
      return Promise.resolve({
        publicReference: payout.publicReference,
        status: "PAID",
        ledgerTransactionId: "ledger",
        paidAt: record.dueAt,
      });
    },
  };
  return { group, record, quote, payout, calls, client };
}

void test("preparation remains distinct from debit and retains the caller's idempotency key", async () => {
  const f = setup();
  const context = await loadTontineContributionContext(
    session,
    reference,
    f.record.publicReference,
    f.client,
  );
  const prepared = await prepareTontineContribution(
    session,
    reference,
    context,
    "stable-key",
    f.client,
  );
  assert.equal(prepared.record.amountDue, "10120");
  assert.equal(prepared.record.status, "INITIATED");
  assert.equal(f.calls.includes("settle"), false);
  assert.ok(f.calls.includes("initiate:stable-key"));
  assert.equal(
    (await confirmTontineContribution(session, reference, prepared, f.client)).status,
    "CONFIRMED",
  );
  assert.equal(f.calls.filter((call) => call === "settle").length, 1);
});
void test("all non-active lifecycle states prohibit preparation without requesting a quote", async () => {
  for (const status of [
    "PAUSED",
    "SUSPENDED_RISK",
    "COMPLETING",
    "COMPLETED",
    "CANCEL_PENDING",
    "CANCELLED",
    "ARCHIVED",
    "UNKNOWN",
  ]) {
    const f = setup();
    const expected = await loadTontineContributionContext(
      session,
      reference,
      f.record.publicReference,
      f.client,
    );
    f.group.status = status;
    f.calls.length = 0;
    await assert.rejects(prepareTontineContribution(session, reference, expected, "key", f.client));
    assert.deepEqual(f.calls, []);
  }
});
void test("pricing or wallet changes force another review before preparation", async () => {
  for (const change of [
    { feeAmount: "200", totalAmount: "10220" },
    { sourceWalletId: "other" },
    { currencyCode: "EUR" },
    { totalAmount: "1" },
    { amountBase: "10001" },
  ]) {
    const f = setup();
    const expected = await loadTontineContributionContext(
      session,
      reference,
      f.record.publicReference,
      f.client,
    );
    Object.assign(f.quote, change);
    await assert.rejects(prepareTontineContribution(session, reference, expected, "key", f.client));
    assert.equal(
      f.calls.some((call) => call.startsWith("initiate")),
      false,
    );
  }
});
void test("an initiated contribution is rechecked before debit, including its persisted source", async () => {
  for (const change of ["PAUSED", "CANCEL_PENDING", "ARCHIVED", "amount", "wallet", "CONFIRMED"]) {
    const f = setup();
    Object.assign(f.record, { status: "INITIATED", sourceWalletId: "original-wallet" });
    const expected = await loadTontineContributionContext(
      session,
      reference,
      f.record.publicReference,
      f.client,
    );
    if (change === "amount") f.record.amountDue = "10001";
    else if (change === "wallet") f.record.sourceWalletId = "other-wallet";
    else if (change === "CONFIRMED") f.record.status = "CONFIRMED";
    else f.group.status = change;
    await assert.rejects(confirmTontineContribution(session, reference, expected, f.client));
    assert.equal(f.calls.includes("settle"), false);
  }
  const f = setup();
  Object.assign(f.record, { status: "INITIATED", sourceWalletId: "original-wallet" });
  const expected = await loadTontineContributionContext(
    session,
    reference,
    f.record.publicReference,
    f.client,
  );
  await confirmTontineContribution(session, reference, expected, f.client);
  assert.deepEqual(f.calls, ["settle"]);
});
void test("missing, duplicate or substituted group/contribution responses fail closed", async () => {
  const f = setup();
  await assert.rejects(
    loadTontineContributionContext(session, "tnt_other", f.record.publicReference, f.client),
  );
  await assert.rejects(loadTontineContributionContext(session, reference, "tnc_other", f.client));
  await assert.rejects(
    loadTontineContributionContext(session, reference, f.record.publicReference, {
      ...f.client,
      schedule: () => Promise.resolve([f.record, f.record]),
    }),
  );
});
void test("payout requires unchanged approval, totals, beneficiaries, group and currency", async () => {
  for (const change of [
    "PAUSED",
    "ARCHIVED",
    "currency",
    "reference",
    "amount",
    "allocation",
    "beneficiary",
    "PAID",
    "BLOCKED",
  ]) {
    const f = setup();
    const expected = structuredClone(f.payout);
    const allocation = f.payout.amounts.allocations[0];
    assert.ok(allocation);
    if (change === "amount") f.payout.amounts.net = "1";
    else if (change === "allocation") allocation.allocationBps = 5000;
    else if (change === "beneficiary") allocation.memberId = "other";
    else if (change === "reference") f.payout.publicReference = "tnpay_other";
    else if (change === "currency") f.group.currencyCode = "EUR";
    else if (["PAID", "BLOCKED"].includes(change)) f.payout.status = change;
    else f.group.status = change;
    await assert.rejects(confirmTontineDistribution(session, reference, expected, "XOF", f.client));
    assert.equal(f.calls.includes("execute"), false);
  }
});
void test("changed beneficiary order requires a new review because remainder ties use frozen order", async () => {
  const f = setup();
  const expected = structuredClone(f.payout);
  f.payout.amounts.allocations.reverse();
  await assert.rejects(confirmTontineDistribution(session, reference, expected, "XOF", f.client));
  assert.deepEqual(f.calls, []);
});
void test("equal credits do not make frozen beneficiary order interchangeable", async () => {
  const f = setup();
  for (const allocation of f.payout.amounts.allocations) {
    allocation.allocationBps = 5000;
    allocation.amount = "9940";
  }
  const expected = structuredClone(f.payout);
  f.payout.amounts.allocations.reverse();
  await assert.rejects(confirmTontineDistribution(session, reference, expected, "XOF", f.client));
  assert.deepEqual(f.calls, []);
});
void test("an approved status with an existing payment marker cannot trigger execution", async () => {
  for (const patch of [
    { paidAt: "2026-10-16T00:00:00Z" },
    { ledgerTransactionId: "already-posted" },
  ]) {
    const f = setup();
    Object.assign(f.payout, patch);
    await assert.rejects(
      confirmTontineDistribution(session, reference, structuredClone(f.payout), "XOF", f.client),
    );
    assert.deepEqual(f.calls, []);
  }
});
void test("rounded payout confirmation preserves displayed ordered credits without recalculation", async () => {
  const f = setup();
  f.payout.amounts.gross = "20001";
  f.payout.amounts.net = "19881";
  const first = f.payout.amounts.allocations[0];
  assert.ok(first);
  first.amount = "14911";
  await confirmTontineDistribution(session, reference, structuredClone(f.payout), "XOF", f.client);
  assert.deepEqual(f.calls, ["execute"]);
});
void test("identical but unbalanced expected and current amounts still prohibit execution", async () => {
  const f = setup();
  f.payout.amounts.net = "1";
  await assert.rejects(
    confirmTontineDistribution(session, reference, structuredClone(f.payout), "XOF", f.client),
  );
  assert.deepEqual(f.calls, []);
});
void test("a paid replacement prevents confirming its superseded original preparation", async () => {
  const f = setup();
  const paid = {
    ...structuredClone(f.payout),
    publicReference: "tnrpay_paid",
    status: "PAID",
    paidAt: f.record.dueAt,
    ledgerTransactionId: "ledger-reduced",
  };
  await assert.rejects(
    confirmTontineDistribution(session, reference, f.payout, "XOF", {
      ...f.client,
      payouts: () => Promise.resolve([f.payout, paid]),
    }),
  );
  assert.deepEqual(f.calls, []);
});
void test("incomplete or mismatched confirmations never become successful payments", async () => {
  const f = setup();
  Object.assign(f.record, { status: "INITIATED", sourceWalletId: "wallet" });
  const expected = await loadTontineContributionContext(
    session,
    reference,
    f.record.publicReference,
    f.client,
  );
  await assert.rejects(
    confirmTontineContribution(session, reference, expected, {
      ...f.client,
      settle: () =>
        Promise.resolve({
          publicReference: f.record.publicReference,
          status: "CONFIRMED",
          amountDue: "1",
          confirmedAt: f.record.dueAt,
        }),
    }),
  );
  await assert.rejects(
    confirmTontineDistribution(session, reference, f.payout, "XOF", {
      ...f.client,
      execute: () => Promise.resolve({ publicReference: f.payout.publicReference, status: "PAID" }),
    }),
  );
});

void test("unavailable reads and duplicate payout dossiers never trigger an execution", async () => {
  const f = setup();
  await assert.rejects(
    confirmTontineDistribution(session, reference, f.payout, "XOF", {
      ...f.client,
      detail: () => Promise.reject(new Error("Network unavailable")),
    }),
  );
  await assert.rejects(
    confirmTontineDistribution(session, reference, f.payout, "XOF", {
      ...f.client,
      payouts: () => Promise.resolve([f.payout, f.payout]),
    }),
  );
  assert.equal(f.calls.includes("execute"), false);
});

void test("quote totals are checked exactly beyond JavaScript's safe integer range", async () => {
  const f = setup();
  const base = "900719925474099300";
  f.record.amountBase = base;
  Object.assign(f.quote, { amountBase: base, totalAmount: "900719925474099420" });
  await loadTontineContributionContext(session, reference, f.record.publicReference, f.client);
  f.quote.totalAmount = "900719925474099421";
  await assert.rejects(
    loadTontineContributionContext(session, reference, f.record.publicReference, f.client),
  );
  for (const change of [
    { requiresExplicitConfirmation: false },
    { feeBreakdownAvailable: false },
    { paymentMethod: "UNKNOWN" },
  ]) {
    const other = setup();
    Object.assign(other.quote, change);
    await assert.rejects(
      loadTontineContributionContext(
        session,
        reference,
        other.record.publicReference,
        other.client,
      ),
    );
  }
});
