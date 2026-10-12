import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { TontinePayoutService } from "../src/tontine/tontine-payout.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import type { LedgerService } from "../src/ledger/ledger.service.js";
import type { NotificationService } from "../src/notification/notification.service.js";

function setup() {
  const contribution = {
    publicReference: "tnc_test",
    status: "CONFIRMED",
    amountBase: 10_000n,
    amountDue: 11_000n,
    dueAt: new Date(0),
    confirmedAt: new Date(0) as Date | null,
    ledgerTransactionId: "posting",
    sourceWallet: { ledgerAccountId: "source" },
    round: { roundNumber: 1 },
    memberId: "private-member",
    member: { receivedTurnAt: null as Date | null },
    tontine: {
      id: "private-group",
      publicReference: "tnt_test",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "SANDBOX",
      collectionLedgerAccountId: "collection",
    },
  };
  const posting = {
    id: "posting",
    status: "POSTED",
    type: "TONTINE_CONTRIBUTION",
    businessReference: "tnc_test",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
    entries: [
      {
        accountId: "source",
        direction: "DEBIT",
        amount: 11_000n,
        status: "POSTED",
        currencyCode: "XOF",
      },
      {
        accountId: "collection",
        direction: "CREDIT",
        amount: 10_000n,
        status: "POSTED",
        currencyCode: "XOF",
      },
      {
        accountId: "fee",
        direction: "CREDIT",
        amount: 1_000n,
        status: "POSTED",
        currencyCode: "XOF",
      },
    ],
  };
  const state = {
    available: true,
    disputes: 0,
    incidents: 0,
    priorRefunds: 0,
    auditFails: false,
    audits: [] as unknown[],
    collectionAvailable: true,
    balance: 10_000n,
    sourceStatus: "NOT_READY",
  };
  const database = {
    $queryRaw: () => Promise.resolve([{ available: false }]),
    ledgerAccount: {
      findFirst: (input: { where: unknown }) => {
        assert.deepEqual(input.where, {
          id: "collection",
          ownerType: "TECHNICAL",
          ownerId: "private-group",
          subtype: "TONTINE_COLLECTION",
          status: "ACTIVE",
          normalBalance: "CREDIT",
          countryCode: "ML",
          environment: "SANDBOX",
          currencyCode: "XOF",
        });
        return Promise.resolve(state.collectionAvailable ? { id: "collection" } : null);
      },
    },
    ledgerEntry: {
      groupBy: () => Promise.resolve([{ direction: "CREDIT", _sum: { amount: state.balance } }]),
    },
    tontineRound: {
      findMany: () =>
        Promise.resolve([
          {
            roundNumber: 1,
            payoutStatus: state.sourceStatus,
            expectedGrossAmount: 10_000n,
            confirmedGrossAmount: 10_000n,
          },
        ]),
    },
    tontineContribution: {
      findFirst: (input: { where: unknown }) => {
        assert.deepEqual(input.where, {
          publicReference: "tnc_test",
          tontine: { publicReference: "tnt_test", countryCode: "ML", environment: "SANDBOX" },
        });
        return Promise.resolve(state.available ? contribution : null);
      },
    },
    ledgerTransaction: {
      findMany: (input: { where: unknown }) => {
        assert.deepEqual(input.where, { id: "posting" });
        return Promise.resolve([posting]);
      },
      count: () => Promise.resolve(state.priorRefunds),
    },
    tontineDispute: { count: () => Promise.resolve(state.disputes) },
    tontineMemberIncident: { count: () => Promise.resolve(state.incidents) },
    tontineAudit: {
      create: (input: unknown) => {
        if (state.auditFails) throw new Error("Audit unavailable");
        state.audits.push(input);
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    $transaction: (run: (client: typeof database) => Promise<unknown>) => run(database),
  };
  const service = new TontinePayoutService(
    prisma as unknown as PrismaService,
    {} as LedgerService,
    {} as NotificationService,
  );
  const assess = () =>
    service.refundAssessment("operator", "tnt_test", "tnc_test", "ML", "SANDBOX");
  return { contribution, posting, state, assess };
}

void test("refund assessment separates principal and charges without authorizing a financial amount", async () => {
  const { contribution, state, assess } = setup();
  const before = structuredClone(contribution);
  const result = await assess();
  assert.deepEqual(result.amounts, {
    principal: "10000",
    charged: "11000",
    feesAndTaxes: "1000",
    authorizedRefundAmount: null,
  });
  assert.equal(result.originalPaymentVerified, true);
  assert.equal(result.refundExecutionAvailable, false);
  assert.equal(result.requiresManualDecision, true);
  assert.deepEqual(result.blockers, [
    "REFUND_EXECUTION_NOT_IMPLEMENTED",
    "FUND_RELEASE_AUTHORIZATION_REQUIRED",
  ]);
  assert.equal(result.fundProtection.releaseAuthorized, false);
  assert.equal(result.fundProtection.committedToRounds, "10000");
  assert.deepEqual(contribution, before);
  assert.equal(state.audits.length, 1);
  assert.doesNotMatch(JSON.stringify(result), /private-member|private-group|ledgerAccountId/);
  assert.match(JSON.stringify(state.audits), /operator/);
});

void test("received benefits, disputes, incidents and prior refunds require separate review", async () => {
  const { contribution, state, assess } = setup();
  contribution.member.receivedTurnAt = new Date(0);
  state.disputes = 1;
  state.incidents = 1;
  state.priorRefunds = 2;
  const result = await assess();
  assert.equal(result.hasReceivedTurn, true);
  assert.equal(result.checks.priorRefundTransactions, 2);
  for (const blocker of [
    "DISPUTE_REVIEW_REQUIRED",
    "INCIDENT_OR_SUCCESSION_REVIEW_REQUIRED",
    "PRIOR_REFUND_RECONCILIATION_REQUIRED",
    "BENEFIT_ALREADY_RECEIVED_REVIEW_REQUIRED",
  ])
    assert.ok(result.blockers.includes(blocker));
  assert.equal(result.amounts.authorizedRefundAmount, null);
});

void test("collection account failures, shortfalls and already-paid source money never authorize a refund", async () => {
  const missing = setup();
  missing.state.collectionAvailable = false;
  await assert.rejects(missing.assess(), /collection account/);
  const depleted = setup();
  depleted.state.balance = 1_000n;
  const shortfall = await depleted.assess();
  assert.ok(shortfall.blockers.includes("COLLECTION_FUNDING_SHORTFALL"));
  assert.equal(shortfall.fundProtection.fundingShortfall, "9000");
  const paid = setup();
  paid.state.sourceStatus = "PAID";
  paid.state.balance = 20_000n;
  const result = await paid.assess();
  assert.ok(result.blockers.includes("SOURCE_ROUND_ALREADY_PAID"));
  assert.equal(result.fundProtection.unattributedBalance, "20000");
  assert.equal(result.fundProtection.authorizedReleasedAmount, null);
});

void test("unconfirmed, foreign, unbalanced or redirected Ledger proof is rejected", async () => {
  for (const reason of [
    "unconfirmed",
    "foreign",
    "unbalanced",
    "redirected",
    "missing-confirmation",
  ] as const) {
    const { contribution, posting, state, assess } = setup();
    if (reason === "unconfirmed") contribution.status = "EXPECTED";
    if (reason === "foreign") posting.countryCode = "FR";
    const debit = posting.entries[0];
    const credit = posting.entries[1];
    assert.ok(debit);
    assert.ok(credit);
    if (reason === "unbalanced") debit.amount = 10_000n;
    if (reason === "redirected") credit.accountId = "another";
    if (reason === "missing-confirmation") contribution.confirmedAt = null;
    await assert.rejects(assess());
    assert.equal(state.audits.length, 0);
  }
});

void test("unavailable scoped contributions and failed audit do not disclose an assessment", async () => {
  for (const condition of ["foreign-reference", "audit-failure"] as const) {
    const { state, assess } = setup();
    if (condition === "foreign-reference") state.available = false;
    else state.auditFails = true;
    await assert.rejects(assess());
    assert.equal(state.audits.length, 0);
  }
});

void test("refund assessment route is private, MFA protected and compliance only", async () => {
  const source = await readFile(
    new URL("../src/tontine/tontine.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /refund-assessment"\)\s+@RequireMfa\(\)\s+@RequirePermissions\(TONTINE_PERMISSIONS.complianceReview\)\s+@Header\("Cache-Control", "private, no-store"\)/,
  );
});
