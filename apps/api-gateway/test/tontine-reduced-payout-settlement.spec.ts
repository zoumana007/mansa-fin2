import assert from "node:assert/strict";
import test from "node:test";
import { TontineReducedPayoutSettlementService } from "../src/tontine/tontine-reduced-payout-settlement.service.js";
import { TontineReducedPayoutService } from "../src/tontine/tontine-reduced-payout.service.js";
import { buildReducedPayoutSnapshot } from "../src/tontine/tontine-reduced-payout-policy.js";
import { buildRoundReplan } from "../src/tontine/tontine-round-replan-policy.js";
import {
  calculateTontinePayout,
  payoutSnapshotHash,
} from "../src/tontine/tontine-payout-policy.js";
import type { PostLedgerTransactionDto } from "../src/ledger/dto/ledger.dto.js";
import { tontinePayoutLedgerEntries } from "../src/tontine/tontine-payout-ledger-entries.js";
const context = { countryCode: "ML", environment: "SANDBOX" };
function setup() {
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
    { mode: "REDUCED_PAYOUT", note: "Réduction consentie" },
    new Date(),
  );
  const payout = {
    version: 1 as const,
    evidenceHash: "b".repeat(64),
    pricingRuleId: "pricing",
    pricingVersion: 1,
    feeAccountId: "fee",
    commissionAccountId: "commission",
    taxAccountId: "tax",
    amounts: calculateTontinePayout(
      15000n,
      {
        fixedFeeAmount: 400n,
        variableFeeBps: 0,
        minimumFeeAmount: null,
        maximumFeeAmount: null,
        taxBps: 1000,
        mansaCommissionBps: 2500,
        merchantCommissionBps: 0,
        partnerCommissionBps: 0,
      },
      [
        { memberId: "m1", userId: "payer", walletId: "w1", accountId: "a1", allocationBps: 7500 },
        { memberId: "m2", userId: "creator", walletId: "w2", accountId: "a2", allocationBps: 2500 },
      ],
    ),
  };
  const original = {
    publicReference: "tnpay_old",
    snapshotHash: "c".repeat(64),
    status: "APPROVED",
  };
  const snapshot = buildReducedPayoutSnapshot(
    "tnd_test",
    plan,
    structuredClone(payout),
    structuredClone(original),
    ["payer", "creator", "proposer"],
  );
  interface Payment {
    id: string;
    publicReference: string;
    preparationId: string;
    roundId: string;
    ledgerTransactionId: string;
    executedByUserId: string;
    preparationSnapshotHash: string;
    paidAt: Date;
  }
  interface Posting {
    id: string;
    status: string;
    type: string;
    businessReference: string;
    createdByUserId: string;
    effectiveAt: Date;
    countryCode: string;
    currencyCode: string;
    environment: string;
    entries: {
      accountId: string;
      direction: string;
      amount: bigint;
      currencyCode: string;
      status: string;
    }[];
  }
  interface Document {
    id: string;
    publicReference: string;
    userId: string;
    walletId: string;
    documentType: string;
    status: string;
    countryCode: string;
    currencyCode: string;
    sourceSnapshot: Record<string, unknown>;
    sourceSnapshotHash: string;
  }
  const state = {
    payment: null as Payment | null,
    posting: null as Posting | null,
    source: {
      id: "round",
      tontineId: "group",
      roundNumber: 1,
      dueAt: new Date(plan.previousDueAt),
      payoutStatus: "APPROVED",
      expectedGrossAmount: 20000n,
      confirmedGrossAmount: 20000n,
      tontine: { id: "group", publicReference: "tnt_test", ...context, currencyCode: "XOF" },
    },
    decision: {
      id: "decision",
      tontineId: "group",
      type: "REFUND_ROUND_REPLAN",
      publicReference: "tnd_test",
      proposedByUserId: "proposer",
      status: "APPROVED",
      payload: plan,
    },
    preparation: {
      id: "prep",
      publicReference: "tnrp_test",
      decisionId: "decision",
      roundId: "round",
      status: "APPROVED",
      snapshot,
      snapshotHash: payoutSnapshotHash(snapshot),
      preparedByUserId: "maker",
      complianceReviewerId: "compliance",
      fraudReviewerId: "fraud",
    },
    original,
    docs: [] as Document[],
    postings: [] as PostLedgerTransactionDto[],
    audits: [] as unknown[],
    notices: [] as unknown[],
    members: [
      { id: "m1", receivedTurnAt: null as Date | null },
      { id: "m2", receivedTurnAt: new Date("2025-01-01") as Date | null },
    ],
  };
  const controls = {
    schema: true,
    permissionDenied: "",
    validFinance: true,
    validReview: true,
    fail: "",
    conflicts: 0,
    quoteCalls: 0,
  };
  const hydrate = () => ({
    row: { ...state.preparation, round: state.source, decision: state.decision },
    snapshot: state.preparation.snapshot,
  });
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
          executor: "tontine.payout.reduced.execute",
          executor2: "tontine.payout.reduced.execute",
          maker: "tontine.payout.reduced.execute",
          payer: "tontine.payout.reduced.execute",
          proposer: "tontine.payout.reduced.execute",
          compliance: "tontine.compliance.review",
          fraud: "tontine.fraud.review",
        };
        return Promise.resolve(
          controls.permissionDenied !== query.where.userId &&
            roles[query.where.userId] === query.where.role.permissions.some.permission.code
            ? { id: "role" }
            : null,
        );
      },
    },
    tontine: { findUnique: () => Promise.resolve({ collectionLedgerAccountId: "collection" }) },
    tontinePayout: { findUnique: () => Promise.resolve(state.original) },
    tontineReducedPayoutPreparation: {
      findFirst: () => Promise.resolve({ round: { tontine: context } }),
    },
    tontineReducedPayoutSettlement: {
      findFirst: () =>
        Promise.resolve(
          state.payment === null ? null : { preparation: { publicReference: "tnrp_test" } },
        ),
      findMany: () =>
        Promise.resolve(
          state.payment === null
            ? []
            : [
                {
                  ...state.payment,
                  createdAt: state.payment.paidAt,
                  preparation: { publicReference: "tnrp_test" },
                  round: { tontine: context },
                },
              ],
        ),
      findUnique: () =>
        Promise.resolve(
          state.payment === null ? null : { ...state.payment, ledgerTransaction: state.posting },
        ),
      findUniqueOrThrow: () => {
        assert.ok(state.payment);
        return Promise.resolve(state.payment);
      },
      create: (query: { data: Omit<Payment, "id"> }) => {
        if (controls.fail === "payment") throw new Error("payment failure");
        assert.equal(state.payment, null);
        state.payment = { id: "payment", ...query.data };
        return Promise.resolve(state.payment);
      },
    },
    tontineRound: {
      updateMany: (query: { where: { payoutStatus: string }; data: { payoutStatus: string } }) => {
        if (
          controls.fail === "claim" ||
          (controls.fail === "round" && query.data.payoutStatus === "PAID") ||
          state.source.payoutStatus !== query.where.payoutStatus
        )
          return Promise.resolve({ count: 0 });
        state.source.payoutStatus = query.data.payoutStatus;
        return Promise.resolve({ count: 1 });
      },
    },
    tontineDecision: {
      updateMany: () => {
        if (controls.fail === "consent") return Promise.resolve({ count: 0 });
        state.decision.status = "EXECUTED";
        return Promise.resolve({ count: 1 });
      },
    },
    tontineMember: {
      findFirst: (query: { where: { id?: string; userId?: string } }) =>
        Promise.resolve(
          controls.fail === "member"
            ? null
            : (state.members.find(
                (member) =>
                  member.id ===
                  (query.where.id ??
                    (query.where.userId === "payer"
                      ? "m1"
                      : query.where.userId === "creator"
                        ? "m2"
                        : "")),
              ) ?? null),
        ),
      updateMany: (query: { where: { id: string }; data: { receivedTurnAt: Date } }) => {
        const member = state.members.find((item) => item.id === query.where.id);
        assert.ok(member);
        member.receivedTurnAt = query.data.receivedTurnAt;
        return Promise.resolve({ count: 1 });
      },
    },
    financialDocument: {
      create: (query: { data: Omit<Document, "id"> }) => {
        if (controls.fail === "document") throw new Error("document failure");
        const document = { id: `doc-${String(state.docs.length)}`, ...query.data };
        state.docs.push(document);
        return Promise.resolve(document);
      },
      findFirst: (query: { where: { userId: string; walletId: string } }) =>
        Promise.resolve(
          state.docs.find(
            (item) => item.userId === query.where.userId && item.walletId === query.where.walletId,
          ) ?? null,
        ),
    },
    financialDocumentAudit: {
      create: () => {
        if (controls.fail === "document-audit") throw new Error("document audit failure");
        return Promise.resolve({});
      },
    },
    tontineAudit: {
      findFirst: () => Promise.resolve(controls.validReview ? { id: "new-bound-review" } : null),
      create: (query: unknown) => {
        if (controls.fail === "audit") throw new Error("audit failure");
        state.audits.push(query);
        return Promise.resolve({});
      },
    },
  };
  const service = new TontineReducedPayoutSettlementService(
    {
      $queryRaw: database.$queryRaw,
      tontineReducedPayoutSettlement: database.tontineReducedPayoutSettlement,
      $transaction: async (run: (db: typeof database) => Promise<unknown>) => {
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
    } as never,
    {
      executionView: (
        row: ReturnType<typeof hydrate>["row"],
        reference: string,
        scope: typeof context,
      ) =>
        new TontineReducedPayoutService({} as never, {} as never, {} as never).executionView(
          row as never,
          reference,
          scope,
        ),
      executionPreparationWithClient: (
        _db: unknown,
        reference: string,
        prep: string,
        scope: typeof context,
      ) => {
        if (
          reference !== "tnt_test" ||
          prep !== "tnrp_test" ||
          scope.countryCode !== "ML" ||
          scope.environment !== "SANDBOX"
        )
          throw new Error("scope denied");
        return Promise.resolve(hydrate());
      },
    } as never,
    {
      approvedPlanWithClient: () => {
        if (
          !controls.validFinance ||
          state.source.payoutStatus === "PAID" ||
          state.decision.status !== "APPROVED"
        )
          throw new Error("financial position changed");
        return Promise.resolve({
          group: { id: "group", collectionLedgerAccountId: "collection" },
          decision: state.decision,
          payload: state.decision.payload,
        });
      },
    } as never,
    {
      reducedQuoteWithClient: () => {
        controls.quoteCalls++;
        return Promise.resolve({
          roundId: "round",
          snapshot: payout,
          originalPayout: state.original,
        });
      },
    } as never,
    {
      postTransactionWithClient: (_db: unknown, input: PostLedgerTransactionDto, actor: string) => {
        if (controls.fail === "ledger") throw new Error("ledger failure");
        assert.ok(typeof input.businessReference === "string");
        state.postings.push(input);
        state.posting = {
          id: "ledger",
          status: controls.fail === "unconfirmed" ? "PREPARED" : "POSTED",
          type: input.type,
          businessReference: input.businessReference,
          createdByUserId: actor,
          effectiveAt: new Date(input.effectiveAt),
          currencyCode: input.currencyCode,
          countryCode: input.countryCode,
          environment: input.environment,
          entries: input.entries.map((entry) => ({
            accountId: entry.accountId,
            direction: entry.direction,
            amount: BigInt(entry.amount),
            status: "POSTED",
            currencyCode: input.currencyCode,
          })),
        };
        return Promise.resolve(state.posting);
      },
    } as never,
    {
      createWithClient: (_db: unknown, input: unknown) => {
        if (controls.fail === "notice") throw new Error("notice failure");
        state.notices.push(input);
        return Promise.resolve({});
      },
    } as never,
  );
  const input = () => ({
    ...context,
    note: "Règlement réduit contrôlé",
    expectedSnapshotHash: state.preparation.snapshotHash,
  });
  const execute = (actor = "executor") => service.execute(actor, "tnt_test", "tnrp_test", input());
  return { service, state, controls, execute, input };
}
void test("an unpaid historical rounded reduced dossier is refused before any new movement", async () => {
  const f = setup();
  const snapshot = f.state.preparation.snapshot;
  snapshot.payout.version = 2;
  snapshot.payout.amounts.fee = "401";
  snapshot.payout.amounts.net = "14559";
  const [first, second] = snapshot.payout.amounts.allocations;
  assert.ok(first && second);
  first.amount = "10919";
  second.amount = "3640";
  f.state.preparation.snapshotHash = payoutSnapshotHash(snapshot);
  const before = structuredClone(f.state);
  await assert.rejects(f.execute(), /Ledger precision/);
  assert.deepEqual(f.state, before);
});
void test("already paid historical rounded evidence can be replayed without a new posting", async () => {
  const f = setup();
  await f.execute();
  // Construct a historical paid fixture, not a migration or rewrite of a real record.
  const snapshot = f.state.preparation.snapshot;
  snapshot.payout.version = 2;
  snapshot.payout.amounts.fee = "401";
  snapshot.payout.amounts.net = "14559";
  const [first, second] = snapshot.payout.amounts.allocations;
  assert.ok(first && second && f.state.payment && f.state.posting);
  first.amount = "10919";
  second.amount = "3640";
  f.state.preparation.snapshotHash = payoutSnapshotHash(snapshot);
  f.state.payment.preparationSnapshotHash = f.state.preparation.snapshotHash;
  f.state.posting.entries = tontinePayoutLedgerEntries(snapshot.payout, "collection").map(
    (entry) => ({
      ...entry,
      amount: BigInt(entry.amount),
      currencyCode: "XOF",
      status: "POSTED",
    }),
  );
  const before = structuredClone(f.state);
  assert.equal((await f.execute()).publicReference, f.state.payment.publicReference);
  assert.deepEqual(f.state, before);
});
void test("reduced settlement posts one balanced distribution, consumes consent and persists private receipts atomically", async () => {
  const f = setup();
  const original = structuredClone(f.state.original);
  const preparation = structuredClone(f.state.preparation);
  const paid = await f.execute();
  assert.equal(paid.status, "PAID");
  assert.equal(f.state.source.payoutStatus, "PAID");
  assert.equal(f.state.decision.status, "EXECUTED");
  assert.deepEqual(f.state.original, original);
  assert.deepEqual(f.state.preparation, preparation);
  assert.equal(f.state.source.expectedGrossAmount, 20000n);
  assert.equal(f.state.source.confirmedGrossAmount, 20000n);
  assert.equal(f.state.postings.length, 1);
  const posting = f.state.postings[0];
  assert.ok(posting);
  assert.equal(
    posting.entries
      .filter((entry) => entry.direction === "DEBIT")
      .reduce((sum, entry) => sum + BigInt(entry.amount), 0n),
    15000n,
  );
  assert.equal(
    posting.entries
      .filter((entry) => entry.direction === "CREDIT")
      .reduce((sum, entry) => sum + BigInt(entry.amount), 0n),
    15000n,
  );
  assert.deepEqual(
    posting.entries
      .filter((entry) => ["a1", "a2"].includes(entry.accountId))
      .map((entry) => entry.amount),
    ["10920", "3640"],
  );
  assert.equal(f.state.docs.length, 2);
  assert.equal(f.state.notices.length, 2);
  assert.equal(f.state.members[1]?.receivedTurnAt?.toISOString(), "2025-01-01T00:00:00.000Z");
  const calls = f.controls.quoteCalls;
  assert.equal((await f.execute("executor2")).publicReference, paid.publicReference);
  assert.equal(f.controls.quoteCalls, calls);
  assert.equal(f.state.postings.length, 1);
  const receipt = await f.service.beneficiaryReceipt("payer", "tnt_test", "tnrp_test");
  assert.equal((receipt.sourceSnapshot as Record<string, unknown>).amountReceived, "10920");
  // Match complete identity values, not accidental fragments inside random hashes/references.
  for (const identity of ["a2", "m2", "creator", "w2"])
    assert.equal(JSON.stringify(receipt).includes(JSON.stringify(identity)), false);
  const pdf = await f.service.beneficiaryReceiptPdf("payer", "tnt_test", "tnrp_test");
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  await assert.rejects(
    f.service.beneficiaryReceipt("stranger", "tnt_test", "tnrp_test"),
    /unavailable/,
  );
});
void test("every financial claim and side-effect failure rolls back the entire reduced payment", async () => {
  for (const failure of [
    "claim",
    "ledger",
    "unconfirmed",
    "round",
    "payment",
    "consent",
    "member",
    "document",
    "document-audit",
    "audit",
    "notice",
  ]) {
    const f = setup();
    const before = structuredClone(f.state);
    f.controls.fail = failure;
    await assert.rejects(f.execute());
    assert.deepEqual(f.state, before, failure);
  }
});
void test("independence, migration, current roles, new reviews and live finance block unsafe payment", async () => {
  for (const reason of [
    "schema",
    "permission",
    "finance",
    "reviews",
    "reviewer",
    "maker",
    "payer",
    "proposer",
    "hash",
    "status",
    "price",
    "original",
  ]) {
    const f = setup();
    if (reason === "schema") f.controls.schema = false;
    if (reason === "permission") f.controls.permissionDenied = "executor";
    if (reason === "finance") f.controls.validFinance = false;
    if (reason === "reviews") f.controls.validReview = false;
    if (reason === "reviewer") f.controls.permissionDenied = "fraud";
    if (reason === "status") f.state.preparation.status = "REJECTED";
    if (reason === "price") f.state.preparation.snapshot.payout.pricingVersion++;
    if (reason === "original") f.state.original.status = "PAID";
    if (reason === "hash")
      await assert.rejects(
        f.service.execute("executor", "tnt_test", "tnrp_test", {
          ...f.input(),
          expectedSnapshotHash: "f".repeat(64),
        }),
      );
    else
      await assert.rejects(
        f.execute(["maker", "payer", "proposer"].includes(reason) ? reason : "executor"),
      );
    assert.equal(f.state.postings.length, 0);
  }
});
void test("a replay or receipt rejects missing, mismatched or altered actual financial evidence", async () => {
  for (const reason of ["entries", "status", "round", "consent", "original", "actor", "document"]) {
    const f = setup();
    await f.execute();
    assert.ok(f.state.posting);
    assert.ok(f.state.payment);
    if (reason === "entries") {
      assert.ok(f.state.posting.entries[0]);
      f.state.posting.entries[0].amount++;
    }
    if (reason === "status") f.state.posting.status = "PREPARED";
    if (reason === "round") f.state.source.payoutStatus = "APPROVED";
    if (reason === "consent") f.state.decision.status = "APPROVED";
    if (reason === "original") f.state.original.status = "PAID";
    if (reason === "actor") f.state.payment.executedByUserId = "payer";
    if (reason === "document") {
      assert.ok(f.state.docs[0]);
      f.state.docs[0].sourceSnapshot.amountReceived = "100";
      f.state.docs[0].sourceSnapshotHash = payoutSnapshotHash(f.state.docs[0].sourceSnapshot);
    }
    await assert.rejects(f.service.beneficiaryReceipt("payer", "tnt_test", "tnrp_test"));
    assert.equal(f.state.postings.length, 1);
  }
});
void test("bounded serialization retries do not duplicate the financial operation", async () => {
  const f = setup();
  f.controls.conflicts = 2;
  await f.execute();
  assert.equal(f.state.postings.length, 1);
  const blocked = setup();
  blocked.controls.conflicts = 3;
  await assert.rejects(blocked.execute(), /serialization/);
  assert.equal(blocked.state.postings.length, 0);
});
void test("existing round receipt and member history use paid evidence, while legacy schema reads remain compatible", async () => {
  const f = setup();
  f.controls.schema = false;
  assert.equal(await f.service.receiptForRound("payer", "tnt_test", 1), null);
  assert.deepEqual(await f.service.history("payer", "tnt_test"), []);
  f.controls.schema = true;
  await f.execute();
  assert.equal((await f.service.receiptForRound("payer", "tnt_test", 1))?.currencyCode, "XOF");
  const history = await f.service.history("payer", "tnt_test");
  assert.equal(history.length, 1);
  assert.equal(history[0]?.amounts.gross, "15000");
  assert.equal(JSON.stringify(history).includes('"a2"'), false);
  assert.deepEqual(await f.service.history("outsider", "tnt_test"), []);
});
void test("execution-only reads expose exact public amounts and consent binding without compliance permission or Ledger accounts", async () => {
  const f = setup();
  const before = await f.service.read("executor", "tnt_test", "tnrp_test", context);
  assert.equal(before.moneyMoved, false);
  assert.equal(before.preparation.amounts.gross, "15000");
  assert.equal(before.preparation.decisionSnapshotHash, f.state.decision.payload.snapshotHash);
  assert.equal(before.preparation.countryCode, "ML");
  assert.equal(before.preparation.environment, "SANDBOX");
  assert.equal(JSON.stringify(before).includes('"accountId"'), false);
  assert.equal(JSON.stringify(before).includes('"preparedByUserId"'), false);
  await f.execute();
  const after = await f.service.read("executor", "tnt_test", "tnrp_test", context);
  assert.equal(after.status, "PAID");
  assert.equal(after.moneyMoved, true);
  assert.equal(after.preparation.snapshotHash, before.preparation.snapshotHash);
  assert.deepEqual(after.preparation.amounts, before.preparation.amounts);
});
