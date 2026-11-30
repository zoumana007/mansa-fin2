import assert from "node:assert/strict";
import test from "node:test";
import { TontineReducedPayoutService } from "../src/tontine/tontine-reduced-payout.service.js";
import {
  buildReducedPayoutSnapshot,
  parseReducedPayoutSnapshot,
} from "../src/tontine/tontine-reduced-payout-policy.js";
import { buildRoundReplan } from "../src/tontine/tontine-round-replan-policy.js";
import {
  calculateTontinePayout,
  calculatePrecisionTontinePayout,
  payoutSnapshotHash,
} from "../src/tontine/tontine-payout-policy.js";
const context = { countryCode: "ML", environment: "SANDBOX" };
const plan = buildRoundReplan(
  {
    version: 1,
    roundNumber: 1,
    ...context,
    currencyCode: "XOF",
    originalGross: "20000",
    remainingGross: "15000",
    refundedPrincipal: "5000",
    previousDueAt: "2026-01-01T00:00:00.000Z",
    evidenceHash: "a".repeat(64),
  },
  { mode: "REDUCED_PAYOUT", note: "Montant réduit consenti" },
  new Date(),
);
const recipients = [
  {
    memberId: "member",
    userId: "payer",
    walletId: "wallet",
    accountId: "account",
    allocationBps: 7500,
  },
  {
    memberId: "member2",
    userId: "creator",
    walletId: "wallet2",
    accountId: "account2",
    allocationBps: 2500,
  },
];
const rule = {
  fixedFeeAmount: 400n,
  variableFeeBps: 0,
  minimumFeeAmount: null,
  maximumFeeAmount: null,
  taxBps: 1000,
  mansaCommissionBps: 2500,
  merchantCommissionBps: 0,
  partnerCommissionBps: 0,
};
void test("reduced exact snapshot binds refunded principal and preserves fractional beneficiary rights", () => {
  const snapshot = buildReducedPayoutSnapshot(
    "tnd_exact",
    plan,
    {
      version: 3,
      evidenceHash: "c".repeat(64),
      pricingRuleId: "pricing",
      pricingVersion: 1,
      amounts: calculatePrecisionTontinePayout(
        15000n,
        { ...rule, fixedFeeAmount: 401n },
        recipients,
      ),
      feeAccountId: "fee",
      commissionAccountId: "commission",
      taxAccountId: "tax",
    },
    null,
    ["proposer", "payer", "creator"],
  );
  assert.deepEqual(parseReducedPayoutSnapshot(snapshot, payoutSnapshotHash(snapshot)), snapshot);
  assert.equal(snapshot.payout.amounts.allocations[0]?.fractionalAtoms, 2500);
  for (const mutate of [
    (value: typeof snapshot) => {
      value.plan.refundedPrincipal = "4999";
    },
    (value: typeof snapshot) => {
      const first = value.payout.amounts.allocations[0];
      assert.ok(first);
      first.fractionalAtoms = 2501;
    },
    (value: typeof snapshot) => {
      value.payout.version = 1;
    },
  ]) {
    const changed = structuredClone(snapshot);
    mutate(changed);
    assert.throws(() => parseReducedPayoutSnapshot(changed, payoutSnapshotHash(changed)));
  }
});
function setup() {
  const source = {
    id: "round",
    tontineId: "group",
    roundNumber: 1,
    dueAt: new Date(plan.previousDueAt),
    expectedGrossAmount: 20000n,
    confirmedGrossAmount: 20000n,
    payoutStatus: "APPROVED",
    tontine: { id: "group", publicReference: "tnt_test", ...context, currencyCode: "XOF" },
  };
  const decision = {
    id: "decision",
    publicReference: "tnd_test",
    tontineId: "group",
    type: "REFUND_ROUND_REPLAN",
    status: "APPROVED",
    proposedByUserId: "proposer",
    payload: plan,
  };
  interface Row {
    id: string;
    publicReference: string;
    decisionId: string;
    roundId: string;
    status: string;
    snapshot: unknown;
    snapshotHash: string;
    preparedByUserId: string;
    complianceReviewerId: string | null;
    fraudReviewerId: string | null;
  }
  const state = {
    row: null as Row | null,
    source,
    decision,
    audits: [] as {
      data: { action: string; actorUserId: string; details: Record<string, unknown> };
    }[],
    oldPayout: {
      publicReference: "tnpay_original",
      snapshotHash: "b".repeat(64),
      status: "APPROVED",
    },
    oldSnapshot: { gross: "20000", approvals: ["old-comp", "old-fraud"] },
    quote: {
      version: 1 as const,
      evidenceHash: "c".repeat(64),
      pricingRuleId: "pricing",
      pricingVersion: 1,
      amounts: calculateTontinePayout(15000n, rule, recipients),
      feeAccountId: "fee",
      commissionAccountId: "commission",
      taxAccountId: "tax",
    },
  };
  const controls = {
    schema: true,
    financialValid: true,
    deniedActor: "",
    fail: "",
    claim: true,
    conflicts: 0,
    preflights: 0,
    quotes: 0,
  };
  const hydrate = () =>
    state.row === null ? null : { ...state.row, round: state.source, decision: state.decision };
  const database = {
    $queryRaw: () => Promise.resolve([{ available: controls.schema }]),
    roleAssignment: {
      findFirst: (query: {
        where: {
          userId: string;
          role: { permissions: { some: { permission: { code: string } } } };
        };
      }) => {
        const roles: Record<string, string> = {
          maker: "tontine.compliance.review",
          proposer: "tontine.compliance.review",
          compliance: "tontine.compliance.review",
          fraud: "tontine.fraud.review",
          creator: "tontine.compliance.review",
        };
        return Promise.resolve(
          query.where.userId !== controls.deniedActor &&
            roles[query.where.userId] === query.where.role.permissions.some.permission.code
            ? { id: "role" }
            : null,
        );
      },
    },
    tontineReducedPayoutPreparation: {
      findFirst: (query: { where: { round: { tontine: Record<string, unknown> } } }) => {
        assert.deepEqual(Object.keys(query.where.round.tontine).sort(), [
          "countryCode",
          "environment",
          "publicReference",
        ]);
        return Promise.resolve(hydrate());
      },
      findUnique: () => Promise.resolve(hydrate()),
      create: (query: {
        data: Omit<Row, "id" | "status" | "complianceReviewerId" | "fraudReviewerId">;
      }) => {
        state.row = {
          ...query.data,
          id: "preparation",
          status: "PENDING_REVIEW",
          complianceReviewerId: null,
          fraudReviewerId: null,
        };
        return Promise.resolve(hydrate());
      },
      updateMany: (query: { data: Partial<Row> }) => {
        if (!controls.claim) return Promise.resolve({ count: 0 });
        assert.ok(state.row);
        Object.assign(state.row, query.data);
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: {
      create: (query: (typeof state.audits)[number]) => {
        if (controls.fail === "audit") throw new Error("audit failed");
        state.audits.push(query);
        return Promise.resolve({});
      },
      findFirst: (query: {
        where: {
          action: string;
          actorUserId: string;
          AND: { details: { path: string[]; equals: unknown } }[];
        };
      }) =>
        Promise.resolve(
          state.audits.find(
            (item) =>
              item.data.action === query.where.action &&
              item.data.actorUserId === query.where.actorUserId &&
              query.where.AND.every(
                (condition) =>
                  item.data.details[condition.details.path[0] ?? ""] === condition.details.equals,
              ),
          ) ?? null,
        ),
    },
  };
  const prisma = {
    $transaction: async (run: (client: typeof database) => Promise<unknown>) => {
      if (controls.conflicts-- > 0)
        throw Object.assign(new Error("serialization"), { code: "P2034" });
      const before = structuredClone(state);
      try {
        return await run(database);
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };
  const replans = {
    approvedPlanWithClient: () => {
      controls.preflights++;
      if (!controls.financialValid || state.decision.status !== "APPROVED")
        throw new Error("financial evidence changed");
      return Promise.resolve({
        group: { id: "group", members: [{ userId: "creator" }, { userId: "payer" }] },
        decision: state.decision,
        payload: state.decision.payload,
      });
    },
  };
  const payouts = {
    reducedQuoteWithClient: (
      _database: unknown,
      _reference: string,
      number: number,
      original: bigint,
      remaining: bigint,
    ) => {
      controls.quotes++;
      assert.equal(number, 1);
      assert.equal(original, 20000n);
      assert.equal(remaining, 15000n);
      return Promise.resolve({
        roundId: "round",
        snapshot: state.quote,
        originalPayout: state.oldPayout,
      });
    },
  };
  const service = new TontineReducedPayoutService(
    prisma as never,
    replans as never,
    payouts as never,
  );
  const prepare = (actor = "maker") =>
    service.prepare(actor, "tnt_test", "tnd_test", {
      ...context,
      note: "Préparation séparée",
      expectedSnapshotHash: plan.snapshotHash,
    });
  const input = () => {
    assert.ok(state.row);
    return {
      ...context,
      note: "Nouvelle revue indépendante",
      expectedSnapshotHash: state.row.snapshotHash,
      approve: true,
    };
  };
  const review = (actor: string, phase: "COMPLIANCE" | "FRAUD", approve = true) => {
    assert.ok(state.row);
    return service.review(actor, "tnt_test", state.row.publicReference, phase, {
      ...input(),
      approve,
    });
  };
  return { service, state, controls, prepare, review, input };
}
void test("reduced preparation preserves history, shared destinations and exact net; replay never reprices", async () => {
  const f = setup();
  const historical = structuredClone({
    source: f.state.source,
    oldPayout: f.state.oldPayout,
    oldSnapshot: f.state.oldSnapshot,
  });
  const first = await f.prepare();
  assert.equal(first.amounts.gross, "15000");
  assert.equal(first.allocationPolicy, "EXACT_V1");
  assert.equal(first.amounts.net, "14560");
  assert.deepEqual(
    first.amounts.allocations.map((item) => item.amount),
    ["10920", "3640"],
  );
  assert.equal(first.executionAvailable, false);
  assert.equal(first.moneyMoved, false);
  assert.equal(JSON.stringify(first).includes("account"), false);
  await f.review("compliance", "COMPLIANCE");
  const approved = await f.review("fraud", "FRAUD");
  assert.equal(approved.status, "APPROVED");
  assert.equal(f.state.decision.status, "APPROVED");
  assert.deepEqual(
    { source: f.state.source, oldPayout: f.state.oldPayout, oldSnapshot: f.state.oldSnapshot },
    historical,
  );
  const calls = f.controls.quotes;
  f.state.quote.amounts.net = "1";
  f.controls.financialValid = false;
  assert.equal((await f.prepare()).snapshotHash, first.snapshotHash);
  assert.equal(f.controls.quotes, calls);
  await assert.rejects(f.prepare("proposer"), /original intent/);
});
void test("new reduced preparations reject historical rounding calculations rather than assigning another member's fraction", async () => {
  const f = setup();
  Object.assign(f.state.quote, {
    version: 2,
    amounts: calculateTontinePayout(15000n, { ...rule, fixedFeeAmount: 401n }, recipients, true),
  });
  await assert.rejects(f.prepare(), /Ledger precision/);
  assert.equal(f.state.row, null);
  assert.deepEqual(f.state.audits, []);
});
void test("an unpaid rounded reduced proof cannot gain new approval but remains refusable", async () => {
  const f = setup();
  await f.prepare();
  assert.ok(f.state.row);
  const snapshot = buildReducedPayoutSnapshot(
    "tnd_test",
    plan,
    {
      ...f.state.quote,
      version: 2,
      amounts: calculateTontinePayout(15000n, { ...rule, fixedFeeAmount: 401n }, recipients, true),
    },
    f.state.oldPayout,
    ["proposer", "payer", "creator"],
  );
  f.state.row.snapshot = snapshot;
  f.state.row.snapshotHash = payoutSnapshotHash(snapshot);
  const before = structuredClone(f.state);
  await assert.rejects(f.review("compliance", "COMPLIANCE"), /Ledger precision/);
  assert.deepEqual(f.state, before);
  assert.equal((await f.review("compliance", "COMPLIANCE", false)).status, "REJECTED");
});
void test("historical rounded proof remains parseable without authorizing a new settlement", () => {
  const f = setup();
  const quote = {
    ...f.state.quote,
    version: 2 as const,
    amounts: calculateTontinePayout(15000n, { ...rule, fixedFeeAmount: 401n }, recipients, true),
  };
  const proof = buildReducedPayoutSnapshot("tnd_test", plan, quote, f.state.oldPayout, [
    "proposer",
    "payer",
    "creator",
  ]);
  assert.deepEqual(
    proof.payout.amounts.allocations.map((item) => item.amount),
    ["10919", "3640"],
  );
  const changed = structuredClone(proof);
  assert.ok(changed.payout.amounts.allocations[0] && changed.payout.amounts.allocations[1]);
  changed.payout.amounts.allocations[0].amount = "10920";
  changed.payout.amounts.allocations[1].amount = "3639";
  assert.throws(
    () => parseReducedPayoutSnapshot(changed, payoutSnapshotHash(changed)),
    /allocation/,
  );
  const legacy = { ...proof, payout: { ...proof.payout, version: 1 as const } };
  assert.throws(() => parseReducedPayoutSnapshot(legacy, payoutSnapshotHash(legacy)), /exactly/);
});
void test("own maker, proposer, members, wrong phase and mismatched fingerprint cannot approve", async () => {
  const f = setup();
  await f.prepare();
  await assert.rejects(f.review("fraud", "FRAUD"), /out of order/);
  for (const actor of ["maker", "proposer", "creator"])
    await assert.rejects(f.review(actor, "COMPLIANCE"), /independent/);
  assert.ok(f.state.row);
  await assert.rejects(
    f.service.review("compliance", "tnt_test", f.state.row.publicReference, "COMPLIANCE", {
      ...f.input(),
      expectedSnapshotHash: "e".repeat(64),
    }),
    /stale/,
  );
  await f.review("compliance", "COMPLIANCE");
  await assert.rejects(f.review("compliance", "COMPLIANCE"), /independent/);
});
void test("live financial proof, pricing, destination and previous payout change block a fresh approval", async () => {
  for (const reason of ["finance", "price", "wallet", "old-payout", "consent"] as const) {
    const f = setup();
    await f.prepare();
    if (reason === "finance") f.controls.financialValid = false;
    if (reason === "price") f.state.quote.pricingVersion++;
    if (reason === "wallet") {
      assert.ok(f.state.quote.amounts.allocations[0]);
      f.state.quote.amounts.allocations[0].walletId = "changed";
    }
    if (reason === "old-payout") f.state.oldPayout.status = "BLOCKED";
    if (reason === "consent") f.state.decision.status = "REJECTED";
    await assert.rejects(f.review("compliance", "COMPLIANCE"));
    assert.equal(f.state.row?.status, "PENDING_REVIEW");
    assert.equal(f.state.row.complianceReviewerId, null);
    assert.equal((await f.review("compliance", "COMPLIANCE", false)).status, "REJECTED");
  }
});
void test("fraud requires a newly recorded compliance approval and its still-active privilege", async () => {
  for (const reason of ["audit", "role"] as const) {
    const f = setup();
    await f.prepare();
    await f.review("compliance", "COMPLIANCE");
    if (reason === "audit") f.state.audits = [];
    else f.controls.deniedActor = "compliance";
    await assert.rejects(
      f.review("fraud", "FRAUD"),
      reason === "audit" ? /evidence missing/ : /permission/,
    );
    assert.equal(f.state.row?.fraudReviewerId, null);
  }
});
void test("migration, scope and role failures stop before financial work; refusal is terminal", async () => {
  const f = setup();
  f.controls.schema = false;
  await assert.rejects(f.prepare(), /migration/);
  f.controls.schema = true;
  f.controls.deniedActor = "maker";
  await assert.rejects(f.prepare(), /permission/);
  assert.equal(f.controls.preflights, 0);
  f.controls.deniedActor = "";
  await f.prepare();
  await f.review("compliance", "COMPLIANCE", false);
  await assert.rejects(f.review("fraud", "FRAUD"), /out of order/);
  assert.ok(f.state.row);
  await assert.rejects(
    f.service.read(
      "compliance",
      "tnt_test",
      f.state.row.publicReference,
      { ...context, countryCode: "FR" },
      "COMPLIANCE",
    ),
    /proof changed/,
  );
  assert.equal(
    (await f.service.readForDecision("maker", "tnt_test", "tnd_test", context))?.status,
    "REJECTED",
  );
});
void test("audit or CAS failure rolls back; serialization retries remain bounded", async () => {
  const f = setup();
  const currentRow = () => f.state.row;
  f.controls.fail = "audit";
  await assert.rejects(f.prepare(), /audit failed/);
  assert.deepEqual(currentRow(), null);
  f.controls.fail = "";
  f.controls.conflicts = 2;
  await f.prepare();
  f.controls.fail = "audit";
  await assert.rejects(f.review("compliance", "COMPLIANCE"), /audit failed/);
  assert.equal(currentRow()?.complianceReviewerId, null);
  f.controls.fail = "";
  f.controls.claim = false;
  await assert.rejects(f.review("compliance", "COMPLIANCE"), /concurrently/);
  assert.equal(currentRow()?.complianceReviewerId, null);
});
void test("reduced snapshot refuses altered amounts, invalid allocations and a deferred consent even with a recomputed hash", () => {
  const f = setup();
  const snapshot = buildReducedPayoutSnapshot("tnd_test", plan, f.state.quote, f.state.oldPayout, [
    "proposer",
    "payer",
    "creator",
  ]);
  assert.deepEqual(parseReducedPayoutSnapshot(snapshot, payoutSnapshotHash(snapshot)), snapshot);
  for (const mutate of [
    (value: typeof snapshot) => {
      value.payout.amounts.gross = "20000";
    },
    (value: typeof snapshot) => {
      value.payout.amounts.tax = "0";
    },
    (value: typeof snapshot) => {
      value.excludedUserIds = ["proposer"];
    },
    (value: typeof snapshot) => {
      value.originalPayout = null;
      value.payout.amounts.allocations.push({
        ...recipients[0],
        memberId: "member",
        userId: "payer",
        walletId: "wallet",
        accountId: "account",
        allocationBps: 7500,
        amount: "10920",
      });
    },
    (value: typeof snapshot) => {
      value.plan = buildRoundReplan(
        plan,
        { mode: "DEFER", newDueAt: "2099-01-01", note: "Report valide" },
        new Date(),
      );
    },
  ]) {
    const changed = structuredClone(snapshot);
    mutate(changed);
    assert.throws(() => parseReducedPayoutSnapshot(changed, payoutSnapshotHash(changed)));
  }
});
