import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { TontinePayoutService } from "../src/tontine/tontine-payout.service.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";
import type { PostLedgerTransactionDto } from "../src/ledger/dto/ledger.dto.js";

function setup(shared = true) {
  const member = (id: string) => ({
    id,
    userId: `user-${id}`,
    status: "ACTIVE",
    user: { kycProfile: { status: "APPROVED", expiresAt: null } },
  });
  const allocations = [
    { memberId: "a", allocationBps: 7_500 },
    { memberId: "b", allocationBps: 2_500 },
  ];
  const round = {
    id: "round",
    roundNumber: 1,
    dueAt: new Date(0),
    expectedGrossAmount: 20_000n,
    confirmedGrossAmount: 20_000n,
    payoutStatus: "PENDING_REVIEW",
    beneficiaryMember: shared ? null : member("a"),
    beneficiaryParticipationShare: shared
      ? {
          status: "ACTIVE",
          holders: allocations.map((item) => ({
            allocationBps: item.allocationBps,
            acceptedAt: new Date(0),
            member: member(item.memberId),
          })),
        }
      : null,
    beneficiaryAllocationSnapshot: shared ? allocations : null,
    contributions: ["a", "b"].map((id) => ({
      publicReference: `contribution-${id}`,
      status: "CONFIRMED",
      amountBase: 10_000n,
      amountDue: 10_000n,
      dueAt: new Date(0),
      confirmedAt: new Date(0),
      ledgerTransactionId: `collection-${id}`,
      sourceWallet: { ledgerAccountId: `source-${id}` },
    })),
    tontine: {
      id: "group",
      publicReference: "tnt_test",
      creatorUserId: "creator",
      status: "ACTIVE",
      countryCode: "ML",
      currencyCode: "XOF",
      environment: "SANDBOX",
      collectionLedgerAccountId: "collection",
      termsVersion: "1",
      ruleVersions: [{ id: "rules", version: 1, payoutPolicyRef: "pricing" as string | null }],
    },
  };
  interface Snapshot {
    amounts: {
      gross: string;
      fee: string;
      tax: string;
      commission: string;
      net: string;
      allocations: {
        memberId: string;
        userId: string;
        walletId: string;
        accountId: string;
        allocationBps: number;
        amount: string;
      }[];
    };
    [key: string]: unknown;
  }
  interface Payout {
    id: string;
    publicReference: string;
    status: string;
    snapshot: Snapshot;
    snapshotHash: string;
    preparedByUserId: string;
    complianceReviewerId: string | null;
    fraudReviewerId: string | null;
    ledgerTransactionId: string | null;
    paidAt: Date | null;
  }
  const state = {
    round,
    payout: null as Payout | null,
    audits: [] as { actorUserId: string; action: string; details: Record<string, unknown> }[],
    ledger: [] as PostLedgerTransactionDto[],
    documents: [] as Record<string, unknown>[],
    notices: [] as string[],
    benefits: [] as string[],
  };
  const controls = {
    precisionEnabled: false,
    conflicts: 0,
    attempts: 0,
    failedClaim: "",
    failEffect: "",
    usersEligible: true,
    walletsAvailable: true,
    collectionValid: true,
    balance: 20_000n,
    approvedRefundConsent: false,
    otherRounds: [] as {
      roundNumber: number;
      payoutStatus: string;
      confirmedGrossAmount: bigint;
      expectedGrossAmount: bigint;
    }[],
    disputes: 0,
    incidents: 0,
    ledgerValid: true,
    approvalEvidence: true,
    ledgerPosted: true,
  };
  const pricing = {
    id: "pricing",
    version: 1,
    method: "MANSA_INTERNAL_TRANSFER",
    status: "ACTIVE",
    environment: "SANDBOX",
    effectiveFrom: new Date(0),
    effectiveTo: null as Date | null,
    fixedFeeAmount: 400n,
    variableFeeBps: 0,
    minimumFeeAmount: null,
    maximumFeeAmount: null,
    taxBps: 1_000,
    mansaCommissionBps: 2_500,
    merchantCommissionBps: 0,
    partnerCommissionBps: 0,
    operatingContext: {
      status: "ACTIVE",
      countryCode: "ML",
      currencyCode: "XOF",
      environment: "SANDBOX",
      effectiveFrom: new Date(0),
      effectiveTo: null,
      allowedPaymentMethods: ["MANSA_INTERNAL_TRANSFER"],
      methodCapabilities: [
        {
          enabled: true,
          countryReady: true,
          legalReady: true,
          complianceReady: true,
          riskReady: true,
          pricingReady: true,
          providerReady: true,
        },
      ],
      transferPricingLedgerBinding: {
        feeRevenueLedgerAccountId: "fee",
        commissionLedgerAccountId: "commission",
        taxLedgerAccountId: "tax",
      },
    },
  };
  const postings = state.round.contributions.map((item) => ({
    id: item.ledgerTransactionId,
    status: "POSTED",
    type: "TONTINE_CONTRIBUTION",
    businessReference: item.publicReference,
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
    entries: [
      {
        accountId: item.sourceWallet.ledgerAccountId,
        direction: "DEBIT",
        amount: item.amountDue,
        status: "POSTED",
        currencyCode: "XOF",
      },
      {
        accountId: "collection",
        direction: "CREDIT",
        amount: item.amountBase,
        status: "POSTED",
        currencyCode: "XOF",
      },
    ],
  }));
  const database = {
    ledgerJournal: {
      findUnique: () =>
        Promise.resolve({ active: true, fractionalPostingEnabled: controls.precisionEnabled }),
    },
    $queryRaw: () => Promise.resolve([{ available: false }]),
    payPricingRule: { findUnique: () => Promise.resolve(pricing) },
    tontineRound: {
      findMany: () => Promise.resolve([state.round, ...controls.otherRounds]),
      findFirst: (input: {
        where: { tontine: { publicReference: string; creatorUserId?: string } };
      }) =>
        Promise.resolve(
          input.where.tontine.publicReference !== "tnt_test" ||
            (input.where.tontine.creatorUserId !== undefined &&
              input.where.tontine.creatorUserId !== "creator")
            ? null
            : state.round,
        ),
      updateMany: (input: { data: { payoutStatus: string } }) => {
        if (controls.failedClaim === "round") return Promise.resolve({ count: 0 });
        state.round.payoutStatus = input.data.payoutStatus;
        return Promise.resolve({ count: 1 });
      },
    },
    tontine: { findFirst: () => Promise.resolve(state.round.tontine) },
    tontineRuleVersion: {
      updateMany: (input: { data: { payoutPolicyRef: string } }) => {
        const version = state.round.tontine.ruleVersions[0];
        assert.ok(version);
        version.payoutPolicyRef = input.data.payoutPolicyRef;
        return Promise.resolve({ count: 1 });
      },
    },
    tontinePayout: {
      findFirst: () =>
        Promise.resolve(
          state.payout?.status === "PAID"
            ? {
                ...state.payout,
                round: { roundNumber: state.round.roundNumber, tontine: state.round.tontine },
              }
            : null,
        ),
      findUnique: () => Promise.resolve(state.payout),
      create: (input: {
        data: Omit<
          Payout,
          | "id"
          | "status"
          | "complianceReviewerId"
          | "fraudReviewerId"
          | "ledgerTransactionId"
          | "paidAt"
        >;
      }) => {
        state.payout = {
          ...input.data,
          id: "payout",
          status: "PENDING_REVIEW",
          complianceReviewerId: null,
          fraudReviewerId: null,
          ledgerTransactionId: null,
          paidAt: null,
        };
        return Promise.resolve(state.payout);
      },
      updateMany: (input: { data: Partial<Payout> }) => {
        if (
          controls.failedClaim === "payout" ||
          (controls.failedClaim === "paid" && input.data.status === "PAID")
        )
          return Promise.resolve({ count: 0 });
        assert.ok(state.payout);
        Object.assign(state.payout, input.data);
        return Promise.resolve({ count: 1 });
      },
      findMany: () =>
        Promise.resolve(
          state.payout === null
            ? []
            : [{ ...state.payout, createdAt: new Date(0), round: { roundNumber: 1 } }],
        ),
    },
    user: {
      findMany: (input: { where: { id: { in: string[] } } }) =>
        Promise.resolve(controls.usersEligible ? input.where.id.in.map((id) => ({ id })) : []),
      findFirst: () => Promise.resolve(controls.usersEligible ? { id: "reviewer" } : null),
      count: () => Promise.resolve(controls.usersEligible ? 2 : 0),
    },
    wallet: {
      findMany: (input: { where: { ownerUserId: string } }) =>
        Promise.resolve(
          controls.walletsAvailable
            ? [
                {
                  id: `wallet-${input.where.ownerUserId}`,
                  ledgerAccountId: `account-${input.where.ownerUserId}`,
                },
              ]
            : [],
        ),
    },
    ledgerAccount: {
      findFirst: () => Promise.resolve(controls.collectionValid ? { id: "collection" } : null),
    },
    tontineDecision: {
      findFirst: () =>
        Promise.resolve(controls.approvedRefundConsent ? { publicReference: "tnd_refund" } : null),
    },
    ledgerTransaction: { findMany: () => Promise.resolve(controls.ledgerValid ? postings : []) },
    ledgerEntry: {
      groupBy: () => Promise.resolve([{ direction: "CREDIT", _sum: { amount: controls.balance } }]),
    },
    tontineDispute: { count: () => Promise.resolve(controls.disputes) },
    tontineMemberIncident: { count: () => Promise.resolve(controls.incidents) },
    tontineMember: {
      findFirst: () => Promise.resolve({ receivedTurnAt: null }),
      updateMany: (input: { where: { id: string } }) => {
        if (controls.failedClaim === "member") return Promise.resolve({ count: 0 });
        state.benefits.push(input.where.id);
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: {
      create: (input: { data: (typeof state.audits)[number] }) => {
        if (controls.failEffect === "audit") throw new Error("audit unavailable");
        state.audits.push(input.data);
        return Promise.resolve({});
      },
      findFirst: (input: { where: { actorUserId: string } }) =>
        Promise.resolve(
          controls.approvalEvidence &&
            state.audits.some(
              (item) =>
                item.actorUserId === input.where.actorUserId &&
                item.action === "tontine.payout.reviewed",
            )
            ? { id: "audit" }
            : null,
        ),
    },
    financialDocument: {
      findFirst: (input: { where: { userId: string } }) =>
        Promise.resolve(state.documents.find((item) => item.userId === input.where.userId) ?? null),
      create: (input: { data: Record<string, unknown> }) => {
        if (controls.failEffect === "document") throw new Error("document unavailable");
        state.documents.push(input.data);
        return Promise.resolve({ id: "document", publicReference: "fnd_test" });
      },
    },
    financialDocumentAudit: {
      create: () => {
        if (controls.failEffect === "document-audit") throw new Error("document audit unavailable");
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    ...database,
    $transaction: async (
      callback: (client: typeof database) => Promise<unknown>,
      options: unknown,
    ) => {
      assert.deepEqual(options, { isolationLevel: "Serializable" });
      controls.attempts += 1;
      const before = structuredClone(state);
      try {
        const result = await callback(database);
        if (controls.conflicts > 0) {
          controls.conflicts -= 1;
          throw Object.assign(new Error("serialization conflict"), { code: "P2034" });
        }
        return result;
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };
  const service = new TontinePayoutService(
    prisma as never,
    {
      postTransactionWithClient: (_database: unknown, input: PostLedgerTransactionDto) => {
        if (controls.failEffect === "ledger") throw new Error("ledger unavailable");
        assert.equal(
          input.entries.reduce(
            (sum, item) => sum + (item.direction === "DEBIT" ? 1n : -1n) * BigInt(item.amount),
            0n,
          ),
          0n,
        );
        state.ledger.push(input);
        return Promise.resolve({
          id: "ledger-payout",
          status: controls.ledgerPosted ? "POSTED" : "PREPARED",
        });
      },
    } as never,
    {
      createWithClient: (_database: unknown, input: { recipientUserId: string }) => {
        if (controls.failEffect === "notification") throw new Error("notification unavailable");
        state.notices.push(input.recipientUserId);
        return Promise.resolve({});
      },
    } as never,
  );
  const approve = async () => {
    await service.prepare("creator", "tnt_test", 1);
    await service.review("compliance", "tnt_test", 1, "COMPLIANCE", true, "Contrôles validés");
    await service.review("fraud", "tnt_test", 1, "FRAUD", true, "Contrôles validés");
  };
  return { service, state, controls, pricing, approve, database };
}
void test("distribution preserves confirmed commitments of unpaid, cancelled and blocked other rounds", async () => {
  for (const payoutStatus of ["NOT_READY", "CANCELLED", "BLOCKED", "FAILED"]) {
    const { service, state, controls, approve } = setup();
    await approve();
    controls.otherRounds = [
      { roundNumber: 2, payoutStatus, confirmedGrossAmount: 5000n, expectedGrossAmount: 5000n },
    ];
    await assert.rejects(service.execute("creator", "tnt_test", 1), /committed to other rounds/);
    assert.equal(state.ledger.length, 0);
    assert.equal(state.documents.length, 0);
    assert.equal(state.payout?.status, "APPROVED");
  }
});
void test("distribution succeeds when all round commitments are funded but freezes an approved refund source", async () => {
  const funded = setup();
  await funded.approve();
  funded.controls.otherRounds = [
    {
      roundNumber: 2,
      payoutStatus: "NOT_READY",
      confirmedGrossAmount: 5000n,
      expectedGrossAmount: 5000n,
    },
  ];
  funded.controls.balance = 25000n;
  await funded.service.execute("creator", "tnt_test", 1);
  assert.equal(funded.state.ledger.length, 1);
  const refund = setup();
  await refund.approve();
  refund.controls.approvedRefundConsent = true;
  await assert.rejects(
    refund.service.execute("creator", "tnt_test", 1),
    /settlement reconciliation/,
  );
  assert.equal(refund.state.ledger.length, 0);
});
void test("invalid or missing source-round commitments prevent any distribution", async () => {
  for (const invalid of ["DUPLICATE", "GROSS", "STATUS"]) {
    const { service, state, controls, approve } = setup();
    await approve();
    controls.otherRounds = [
      {
        roundNumber: invalid === "DUPLICATE" ? 1 : 2,
        payoutStatus: invalid === "STATUS" ? "UNKNOWN" : "NOT_READY",
        confirmedGrossAmount: 5000n,
        expectedGrossAmount: invalid === "GROSS" ? 4000n : 5000n,
      },
    ];
    controls.balance = 25000n;
    await assert.rejects(
      service.execute("creator", "tnt_test", 1),
      /commitments require reconciliation/,
    );
    assert.equal(state.ledger.length, 0);
  }
});

void test("shared distribution traverses preparation, two independent approvals and one balanced ledger posting", async () => {
  const { service, state, approve } = setup();
  await approve();
  const result = await service.execute("creator", "tnt_test", 1);
  assert.equal(result.status, "PAID");
  assert.equal(state.round.payoutStatus, "PAID");
  assert.equal(state.ledger.length, 1);
  const posting = state.ledger[0];
  assert.ok(posting);
  assert.equal(posting.type, "TONTINE_PAYOUT");
  assert.deepEqual(
    posting.entries
      .filter((item) => item.label === "Bénéfice du tour tontine")
      .map((item) => item.amount),
    ["14670", "4890"],
  );
  assert.equal(state.documents.length, 2);
  assert.deepEqual(state.notices, ["user-a", "user-b"]);
  const repeat = await service.execute("creator", "tnt_test", 1);
  assert.deepEqual(repeat, result);
  assert.equal(state.documents.length, 2);
  assert.equal(state.ledger.length, 1);
  const history = await service.history("user-a", "tnt_test");
  assert.equal(history[0]?.status, "PAID");
  assert.equal(JSON.stringify(history).includes("account-user"), false);
});

void test("reduced exact quote selects v3 only under the journal gate and rechecks it on fresh validation", async () => {
  const f = setup();
  f.controls.precisionEnabled = true;
  f.pricing.fixedFeeAmount = 401n;
  const before = structuredClone(f.state);
  const quote = await f.service.reducedQuoteWithClient(
    f.database as never,
    "tnt_test",
    1,
    20000n,
    15000n,
  );
  assert.equal(quote.snapshot.version, 3);
  assert.equal(quote.snapshot.amounts.allocations[0]?.fractionalAtoms, 2500);
  assert.deepEqual(f.state, before);
  f.controls.precisionEnabled = false;
  await assert.rejects(
    f.service.reducedQuoteWithClient(f.database as never, "tnt_test", 1, 20000n, 15000n, 3),
    /journal is disabled/,
  );
  await assert.rejects(
    f.service.reducedQuoteWithClient(f.database as never, "tnt_test", 1, 20000n, 15000n),
  );
  assert.deepEqual(f.state, before);
});
void test("reduced quote reuses live pricing and beneficiaries without changing any historical preparation", async () => {
  const { service, state, pricing, database } = setup();
  await service.prepare("creator", "tnt_test", 1);
  const before = structuredClone(state);
  const quote = await service.reducedQuoteWithClient(
    database as never,
    "tnt_test",
    1,
    20000n,
    15000n,
  );
  assert.equal(quote.snapshot.amounts.gross, "15000");
  assert.equal(quote.snapshot.amounts.net, "14560");
  assert.equal(quote.originalPayout?.publicReference, state.payout?.publicReference);
  assert.deepEqual(state, before);
  assert.equal(pricing.status, "ACTIVE");
  pricing.fixedFeeAmount = 800n;
  assert.equal(
    (await service.reducedQuoteWithClient(database as never, "tnt_test", 1, 20000n, 15000n))
      .snapshot.amounts.fee,
    "800",
  );
  pricing.status = "DRAFT";
  await assert.rejects(
    service.reducedQuoteWithClient(database as never, "tnt_test", 1, 20000n, 15000n),
    /pricing context/,
  );
  await assert.rejects(
    service.reducedQuoteWithClient(database as never, "tnt_test", 1, 20000n, 20000n),
    /source/,
  );
});
void test("exact entitlement preview exposes rights but creates neither a preparation nor a balance", async () => {
  const f = setup();
  f.pricing.fixedFeeAmount = 401n;
  const before = structuredClone(f.state);
  const result = await f.service.exactEntitlements("creator", "tnt_test", 1);
  assert.equal(result.kind, "EXACT_ENTITLEMENT_PREVIEW");
  assert.equal(result.requiresPrecisionLedger, true);
  assert.equal(result.moneyMoved, false);
  assert.equal(result.persistedCredit, false);
  assert.equal(result.executionAvailable, false);
  assert.deepEqual(
    result.amounts.allocations.map((item) => item.entitlement),
    [
      { version: 1, unit: "MINOR_UNIT", numerator: "58677", denominator: "4" },
      { version: 1, unit: "MINOR_UNIT", numerator: "19559", denominator: "4" },
    ],
  );
  assert.equal(JSON.stringify(result).includes("accountId"), false);
  assert.equal(JSON.stringify(result).includes("walletId"), false);
  assert.equal(JSON.stringify(result).includes("userId"), false);
  assert.equal(f.state.audits.length, before.audits.length + 1);
  assert.deepEqual({ ...f.state, audits: [] }, { ...before, audits: [] });
});
void test("exact entitlement preview preserves all existing eligibility and history boundaries", async () => {
  for (const change of [
    "actor",
    "kyc",
    "wallet",
    "pricing",
    "audit",
    "PAID",
    "PROCESSING",
    "PAUSED",
  ]) {
    const f = setup();
    if (change === "kyc") f.controls.usersEligible = false;
    else if (change === "wallet") f.controls.walletsAvailable = false;
    else if (change === "pricing") f.pricing.status = "DRAFT";
    else if (change === "audit") f.controls.failEffect = "audit";
    else if (change === "PAUSED") f.state.round.tontine.status = "PAUSED";
    else if (change === "PAID" || change === "PROCESSING") f.state.round.payoutStatus = change;
    const before = structuredClone(f.state);
    await assert.rejects(
      f.service.exactEntitlements(change === "actor" ? "outsider" : "creator", "tnt_test", 1),
    );
    assert.deepEqual(f.state, before);
  }
  const f = setup();
  await assert.rejects(f.service.exactEntitlements("creator", "tnt_test", 0));
  const preview = await f.service.exactEntitlements("creator", "tnt_test", 1);
  assert.equal(preview.requiresPrecisionLedger, false);
  assert.equal(preview.executionAvailable, false);
  assert.equal(preview.amounts.allocations[0]?.entitlement.denominator, "1");
});
void test("new standard and reduced preparations refuse fractional credits without writing or moving funds", async () => {
  const f = setup();
  f.pricing.fixedFeeAmount = 401n;
  const before = structuredClone(f.state);
  await assert.rejects(f.service.prepare("creator", "tnt_test", 1), /exactly/);
  await assert.rejects(
    f.service.reducedQuoteWithClient(f.database as never, "tnt_test", 1, 20000n, 15000n),
    /exactly/,
  );
  assert.deepEqual(f.state, before);
});
void test("an approved historical rounded preparation cannot create a new payout", async () => {
  const f = setup();
  await f.service.prepare("creator", "tnt_test", 1);
  await f.approve();
  assert.ok(f.state.payout);
  const snapshot = f.state.payout.snapshot;
  snapshot.version = 2;
  snapshot.amounts.fee = "401";
  snapshot.amounts.net = "19559";
  const [first, second] = snapshot.amounts.allocations;
  assert.ok(first && second);
  first.amount = "14669";
  second.amount = "4890";
  f.state.payout.snapshotHash = payoutSnapshotHash(snapshot);
  const before = structuredClone(f.state);
  await assert.rejects(f.service.execute("creator", "tnt_test", 1), /exactly/);
  assert.deepEqual(f.state, before);
});
void test("an obsolete rounded preparation can be refused without approving or paying it", async () => {
  const f = setup();
  await f.service.prepare("creator", "tnt_test", 1);
  assert.ok(f.state.payout);
  const snapshot = f.state.payout.snapshot;
  snapshot.version = 2;
  snapshot.amounts.fee = "401";
  snapshot.amounts.net = "19559";
  const [first, second] = snapshot.amounts.allocations;
  assert.ok(first && second);
  first.amount = "14669";
  second.amount = "4890";
  f.state.payout.snapshotHash = payoutSnapshotHash(snapshot);
  await assert.rejects(
    f.service.review("compliance", "tnt_test", 1, "COMPLIANCE", true, "Nouvelle revue"),
    /exactly/,
  );
  assert.equal(
    (
      await f.service.review(
        "compliance",
        "tnt_test",
        1,
        "COMPLIANCE",
        false,
        "Répartition non exacte",
      )
    ).status,
    "BLOCKED",
  );
  assert.deepEqual(f.state.ledger, []);
  assert.deepEqual(f.state.documents, []);
});
void test("individual distribution credits the entire net amount and preparation replay freezes pricing", async () => {
  const { service, state, pricing, approve } = setup(false);
  const first = await service.prepare("creator", "tnt_test", 1);
  pricing.fixedFeeAmount = 800n;
  assert.deepEqual(await service.prepare("creator", "tnt_test", 1), first);
  await approve();
  await service.execute("creator", "tnt_test", 1);
  assert.equal(state.ledger[0]?.entries[1]?.amount, "19560");
  assert.equal(state.documents.length, 1);
});

void test("creator, recipients and identical reviewers cannot self-approve or bypass the two steps", async () => {
  for (const actor of ["creator", "user-a", "user-b"]) {
    const { service } = setup();
    await service.prepare("creator", "tnt_test", 1);
    await assert.rejects(
      service.review(actor, "tnt_test", 1, "COMPLIANCE", true, "Approve"),
      /independent/,
    );
  }
  const { service, state } = setup();
  await service.prepare("creator", "tnt_test", 1);
  await assert.rejects(service.execute("creator", "tnt_test", 1), /two independent/);
  await assert.rejects(
    service.review("fraud", "tnt_test", 1, "FRAUD", true, "Approve"),
    /no longer/,
  );
  await service.review("compliance", "tnt_test", 1, "COMPLIANCE", true, "Approve");
  await assert.rejects(
    service.review("compliance", "tnt_test", 1, "FRAUD", true, "Approve"),
    /independent/,
  );
  assert.equal(state.ledger.length, 0);
});

void test("review rejection blocks the round without moving funds", async () => {
  const { service, state } = setup();
  await service.prepare("creator", "tnt_test", 1);
  await service.review("compliance", "tnt_test", 1, "COMPLIANCE", false, "Unresolved risk");
  assert.equal(state.payout?.status, "BLOCKED");
  assert.equal(state.round.payoutStatus, "BLOCKED");
  await assert.rejects(service.execute("creator", "tnt_test", 1), /two independent/);
  assert.equal(state.ledger.length, 0);
});

void test("invalid internal review inputs cannot bypass the ordered approvals", async () => {
  const cases: unknown[][] = [
    ["OTHER", true, "Approve"],
    ["FRAUD", "true", "Approve"],
    ["COMPLIANCE", true, null],
    ["COMPLIANCE", true, "   "],
    ["COMPLIANCE", true, "x".repeat(501)],
  ];
  for (const input of cases) {
    const { service, state } = setup();
    await service.prepare("creator", "tnt_test", 1);
    const [phase, approve, note] = input as Parameters<typeof service.review> extends [
      string,
      string,
      number,
      ...infer Decision,
    ]
      ? Decision
      : never;
    await assert.rejects(service.review("reviewer", "tnt_test", 1, phase, approve, note), /review/);
    assert.equal(state.payout?.status, "PENDING_REVIEW");
    assert.equal(state.round.payoutStatus, "PENDING_REVIEW");
    assert.equal(state.ledger.length, 0);
  }
});

void test("neither compliance nor fraud rejection can be overwritten or re-prepared", async () => {
  for (const phase of ["COMPLIANCE", "FRAUD"] as const) {
    const { service, state } = setup();
    await service.prepare("creator", "tnt_test", 1);
    if (phase === "FRAUD")
      await service.review("compliance", "tnt_test", 1, "COMPLIANCE", true, "Validated");
    const reviewer = phase === "COMPLIANCE" ? "compliance" : "fraud";
    await service.review(reviewer, "tnt_test", 1, phase, false, "Unresolved risk");
    await assert.rejects(service.review(reviewer, "tnt_test", 1, phase, true, "Now approve"));
    await assert.rejects(service.review("another-reviewer", "tnt_test", 1, phase, true, "Approve"));
    const prepared = await service.prepare("creator", "tnt_test", 1);
    assert.equal(prepared.status, "BLOCKED");
    assert.equal(state.round.payoutStatus, "BLOCKED");
    await assert.rejects(service.execute("creator", "tnt_test", 1));
    assert.equal(state.ledger.length, 0);
    assert.equal(state.documents.length, 0);
  }
});

void test("unavailable wallets, accounts, collection, pricing and unresolved incidents cannot prepare", async () => {
  for (const reason of ["wallet", "user", "ledger", "dispute", "incident", "pricing", "status"]) {
    const { service, state, controls, pricing } = setup();
    if (reason === "wallet") controls.walletsAvailable = false;
    if (reason === "user") controls.usersEligible = false;
    if (reason === "ledger") controls.ledgerValid = false;
    if (reason === "dispute") controls.disputes = 1;
    if (reason === "incident") controls.incidents = 1;
    if (reason === "pricing") pricing.status = "DRAFT";
    if (reason === "status") state.round.tontine.status = "SUSPENDED_RISK";
    await assert.rejects(service.prepare("creator", "tnt_test", 1));
    assert.equal(state.payout, null);
    assert.equal(state.ledger.length, 0);
  }
});

void test("changed positions, insufficient funds, missing approval evidence and forged snapshots cannot execute", async () => {
  for (const reason of [
    "position",
    "balance",
    "approvals",
    "hash",
    "amount",
    "collection",
    "unposted",
    "country",
  ]) {
    const { service, state, controls, pricing, approve } = setup();
    await approve();
    assert.ok(state.payout);
    if (reason === "position") state.round.tontine.termsVersion = "2";
    if (reason === "balance") controls.balance = 19_999n;
    if (reason === "approvals") controls.approvalEvidence = false;
    if (reason === "hash") state.payout.snapshotHash = "tampered";
    if (reason === "amount") {
      state.payout.snapshot.amounts.net = "999999";
      state.payout.snapshotHash = payoutSnapshotHash(state.payout.snapshot);
    }
    if (reason === "collection") controls.collectionValid = false;
    if (reason === "unposted") controls.ledgerPosted = false;
    if (reason === "country") pricing.operatingContext.countryCode = "FR";
    await assert.rejects(service.execute("creator", "tnt_test", 1));
    assert.equal(state.payout.status, "APPROVED");
    assert.equal(state.round.payoutStatus, "APPROVED");
    assert.equal(state.ledger.length, 0);
    assert.equal(state.documents.length, 0);
  }
});

void test("every failed claim and side effect rolls back the full financial distribution", async () => {
  for (const failure of [
    "payout",
    "paid",
    "round",
    "member",
    "ledger",
    "document",
    "document-audit",
    "notification",
    "audit",
  ]) {
    const { service, state, controls, approve } = setup();
    await approve();
    if (["payout", "paid", "round", "member"].includes(failure)) controls.failedClaim = failure;
    else controls.failEffect = failure;
    await assert.rejects(service.execute("creator", "tnt_test", 1));
    assert.equal(state.payout?.status, "APPROVED");
    assert.equal(state.round.payoutStatus, "APPROVED");
    assert.equal(state.ledger.length, 0);
    assert.equal(state.documents.length, 0);
    assert.equal(state.notices.length, 0);
  }
});

void test("bounded transaction retries commit one distribution; exhaustion leaves no financial effects", async () => {
  for (const conflicts of [2, 3]) {
    const { service, state, controls, approve } = setup();
    await approve();
    controls.attempts = 0;
    controls.conflicts = conflicts;
    const operation = service.execute("creator", "tnt_test", 1);
    if (conflicts === 2) {
      assert.equal((await operation).status, "PAID");
      assert.equal(state.ledger.length, 1);
      assert.equal(state.documents.length, 2);
    } else {
      await assert.rejects(operation);
      assert.equal(state.payout?.status, "APPROVED");
      assert.equal(state.ledger.length, 0);
    }
    assert.equal(controls.attempts, 3);
  }
});

void test("pricing configuration is explicit, audited once, and cannot silently replace an existing rule", async () => {
  const { service, state } = setup();
  const version = state.round.tontine.ruleVersions[0];
  assert.ok(version);
  version.payoutPolicyRef = null;
  state.round.tontine.status = "DRAFT";
  await service.configurePricing(
    "compliance",
    "tnt_test",
    "pricing",
    "Payout tariff configuration",
  );
  await service.configurePricing("compliance", "tnt_test", "pricing", "Replay");
  assert.equal(
    state.audits.filter((item) => item.action === "tontine.payout.pricing_configured").length,
    1,
  );
  await assert.rejects(
    service.configurePricing("compliance", "tnt_test", "other", "New tariff"),
    /new rule version/,
  );
});

void test("receipts expose only the beneficiary's verified financial proof", async () => {
  const { service, state, approve } = setup();
  await assert.rejects(service.receipt("user-a", "tnt_test", 1));
  await approve();
  await service.execute("creator", "tnt_test", 1);
  const receipt = await service.receipt("user-a", "tnt_test", 1);
  assert.equal((receipt.sourceSnapshot as { amountReceived: string }).amountReceived, "14670");
  assert.equal(
    (await service.receiptPdf("user-a", "tnt_test", 1)).subarray(0, 5).toString(),
    "%PDF-",
  );
  await assert.rejects(service.receipt("outsider", "tnt_test", 1));
  await assert.rejects(service.receipt("creator", "tnt_test", 1));
  await assert.rejects(service.receipt("user-a", "tnt_test", 0));
  const document = state.documents[0];
  assert.ok(document);
  const original = structuredClone(document);
  document.sourceSnapshot = {
    ...(document.sourceSnapshot as Record<string, unknown>),
    amountReceived: "19560",
    allocationBps: 10000,
  };
  document.sourceSnapshotHash = payoutSnapshotHash(document.sourceSnapshot);
  await assert.rejects(service.receipt("user-a", "tnt_test", 1));
  Object.assign(document, original);
  document.status = "VOIDED";
  await assert.rejects(service.receiptPdf("user-a", "tnt_test", 1));
  Object.assign(document, original);
  document.sourceSnapshotHash = "invalid";
  await assert.rejects(service.receipt("user-a", "tnt_test", 1));
});

void test("an activated group cannot silently acquire a new distribution tariff", async () => {
  const { service, state } = setup();
  const rules = state.round.tontine.ruleVersions[0];
  assert.ok(rules);
  rules.payoutPolicyRef = null;
  await assert.rejects(
    service.configurePricing("compliance", "tnt_test", "pricing", "Initial tariff"),
    /before activation/,
  );
  assert.equal(rules.payoutPolicyRef, null);
  assert.equal(state.audits.length, 0);
});

void test("distribution routes enforce MFA and separate compliance and fraud permissions", async () => {
  const controller = await readFile(
    new URL("../src/tontine/tontine.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    controller,
    /payout-compliance-review[\s\S]*?@RequireMfa\(\)[\s\S]*?@RequirePermissions\(TONTINE_PERMISSIONS.complianceReview\)/,
  );
  assert.match(
    controller,
    /payout-fraud-review[\s\S]*?@RequireMfa\(\)[\s\S]*?@RequirePermissions\(TONTINE_PERMISSIONS.fraudReview\)/,
  );
  assert.match(controller, /payout-execute[\s\S]*?@RequireMfa\(\)/);
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20261213000000_add_tontine_payout_execution/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(migration, /UNIQUE INDEX "tontine_payouts_round_id_key"/);
  assert.match(migration, /reviewers_distinct/);
  assert.match(migration, /paid_evidence/);
});
