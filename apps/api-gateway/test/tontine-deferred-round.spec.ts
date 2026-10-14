import assert from "node:assert/strict";
import test from "node:test";
import { TontineDeferredRoundService } from "../src/tontine/tontine-deferred-round.service.js";
import {
  buildDeferredRoundSnapshot,
  parseDeferredRoundSnapshot,
} from "../src/tontine/tontine-deferred-round-policy.js";
import { buildRoundReplan } from "../src/tontine/tontine-round-replan-policy.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";
const context = { countryCode: "ML", environment: "SANDBOX" };
const payload = buildRoundReplan(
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
  { mode: "DEFER", newDueAt: "2099-01-01T00:00:00.000Z", note: "Report consenti par le groupe" },
  new Date(),
);
function setup() {
  const source = {
    id: "round",
    tontineId: "group",
    roundNumber: 1,
    dueAt: new Date(payload.previousDueAt),
    graceEndsAt: new Date("2026-01-03T00:00:00Z") as Date | null,
    payoutStatus: "APPROVED",
    expectedGrossAmount: 20000n,
    confirmedGrossAmount: 20000n,
    tontine: { id: "group", publicReference: "tnt_test", ...context },
  };
  const group = { id: "group", members: [{ userId: "creator" }, { userId: "payer" }] };
  const decision = {
    id: "decision",
    publicReference: "tnd_test",
    proposedByUserId: "proposer",
    tontineId: "group",
    type: "REFUND_ROUND_REPLAN",
    status: "APPROVED",
    payload,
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
    appliedByUserId: string | null;
    appliedAt: Date | null;
  }
  const state = {
    row: null as Row | null,
    source,
    decision,
    audits: [] as unknown[],
    notices: [] as unknown[],
    contributionDueAt: new Date(payload.previousDueAt),
    originalPayoutSnapshot: { gross: "20000", oldApprovals: ["old-compliance", "old-fraud"] },
  };
  const controls = {
    schema: true,
    deniedActor: "",
    financialValid: true,
    reviewEvidence: true,
    fail: "",
    claims: true,
    conflicts: 0,
    preflights: 0,
  };
  const hydrate = () =>
    state.row === null ? null : { ...state.row, decision: state.decision, round: state.source };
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
          compliance: "tontine.compliance.review",
          fraud: "tontine.fraud.review",
          executor: "tontine.round.replan.apply",
          proposer: "tontine.compliance.review",
          payer: "tontine.compliance.review",
        };
        const role = roles[query.where.userId];
        return Promise.resolve(
          query.where.userId !== controls.deniedActor &&
            role === query.where.role.permissions.some.permission.code
            ? { id: "role" }
            : null,
        );
      },
    },
    tontineRound: {
      findFirst: () => Promise.resolve(state.source),
      updateMany: (query: {
        where: { dueAt: Date; expectedGrossAmount: bigint; confirmedGrossAmount: bigint };
        data: { dueAt: Date; graceEndsAt: Date | null; payoutStatus: string };
      }) => {
        assert.equal(query.where.expectedGrossAmount, 20000n);
        assert.equal(query.where.confirmedGrossAmount, 20000n);
        if (controls.fail === "round") return Promise.resolve({ count: 0 });
        Object.assign(state.source, query.data);
        return Promise.resolve({ count: 1 });
      },
    },
    tontineDeferredRoundApplication: {
      findFirst: (query: { where: { round: { tontine: Record<string, unknown> } } }) => {
        assert.deepEqual(query.where.round.tontine, {
          publicReference: "tnt_test",
          countryCode: "ML",
          environment: "SANDBOX",
        });
        return Promise.resolve(hydrate());
      },
      findUnique: () => Promise.resolve(hydrate()),
      create: (query: {
        data: Omit<
          Row,
          | "id"
          | "status"
          | "complianceReviewerId"
          | "fraudReviewerId"
          | "appliedByUserId"
          | "appliedAt"
        >;
      }) => {
        state.row = {
          ...query.data,
          id: "application",
          status: "PENDING_REVIEW",
          complianceReviewerId: null,
          fraudReviewerId: null,
          appliedByUserId: null,
          appliedAt: null,
        };
        return Promise.resolve(hydrate());
      },
      updateMany: (query: { data: Partial<Row> }) => {
        if (!controls.claims || controls.fail === "application")
          return Promise.resolve({ count: 0 });
        assert.ok(state.row);
        Object.assign(state.row, query.data);
        return Promise.resolve({ count: 1 });
      },
    },
    tontineDecision: {
      updateMany: (query: { data: { status: string } }) => {
        if (controls.fail === "decision") return Promise.resolve({ count: 0 });
        state.decision.status = query.data.status;
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: {
      findFirst: () => Promise.resolve(controls.reviewEvidence ? { id: "audit" } : null),
      create: (input: unknown) => {
        if (controls.fail === "audit") throw new Error("audit failure");
        state.audits.push(input);
        return Promise.resolve({});
      },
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
        throw new Error("financial position changed");
      return Promise.resolve({ group, decision: state.decision, payload: state.decision.payload });
    },
  };
  const service = new TontineDeferredRoundService(
    prisma as never,
    replans as never,
    {
      createWithClient: (_client: unknown, input: unknown) => {
        if (controls.fail === "notification") throw new Error("notification failure");
        state.notices.push(input);
        return Promise.resolve({});
      },
    } as never,
  );
  const prepare = () =>
    service.prepare("maker", "tnt_test", "tnd_test", {
      ...context,
      note: "Préparation du report contrôlé",
      expectedSnapshotHash: payload.snapshotHash,
    });
  const input = () => {
    assert.ok(state.row);
    return {
      ...context,
      note: "Vérification du report contrôlé",
      expectedSnapshotHash: state.row.snapshotHash,
    };
  };
  const approve = async () => {
    await prepare();
    assert.ok(state.row);
    await service.review("compliance", "tnt_test", state.row.publicReference, "COMPLIANCE", {
      ...input(),
      approve: true,
    });
    await service.review("fraud", "tnt_test", state.row.publicReference, "FRAUD", {
      ...input(),
      approve: true,
    });
  };
  const apply = () => {
    assert.ok(state.row);
    return service.apply("executor", "tnt_test", state.row.publicReference, input());
  };
  return { service, state, controls, prepare, approve, apply, input };
}
void test("deferred policy preserves grace duration, exact amounts and excluded operators", () => {
  const source = {
    dueAt: new Date(payload.previousDueAt),
    graceEndsAt: new Date("2026-01-03"),
    payoutStatus: "APPROVED",
  };
  const snapshot = buildDeferredRoundSnapshot(
    payload,
    "tnd_test",
    source,
    ["proposer", "payer", "payer"],
    new Date(),
  );
  assert.equal(snapshot.newGraceEndsAt, "2099-01-03T00:00:00.000Z");
  assert.deepEqual(snapshot.excludedUserIds, ["payer", "proposer"]);
  assert.deepEqual(parseDeferredRoundSnapshot(snapshot, payoutSnapshotHash(snapshot)), snapshot);
  assert.throws(() =>
    parseDeferredRoundSnapshot(
      { ...snapshot, newGraceEndsAt: "2099-01-02" },
      payoutSnapshotHash({ ...snapshot, newGraceEndsAt: "2099-01-02" }),
    ),
  );
  assert.throws(() =>
    buildDeferredRoundSnapshot(
      { ...payload, mode: "REDUCED_PAYOUT", newDueAt: null },
      "tnd_test",
      source,
      ["proposer"],
      new Date(),
    ),
  );
  assert.throws(() =>
    buildDeferredRoundSnapshot(
      payload,
      "tnd_test",
      { ...source, graceEndsAt: new Date("2025-01-01") },
      ["proposer"],
      new Date(),
    ),
  );
});
void test("two new reviews apply only the date and grace; original payout and contributions remain immutable", async () => {
  const f = setup();
  const original = structuredClone(f.state.originalPayoutSnapshot);
  const contribution = f.state.contributionDueAt.toISOString();
  await f.approve();
  const result = await f.apply();
  assert.equal(result.status, "APPLIED");
  assert.equal(result.moneyMoved, false);
  assert.equal(result.payoutStillBlocked, true);
  assert.equal(f.state.source.dueAt.toISOString(), payload.newDueAt);
  assert.equal(f.state.source.graceEndsAt?.toISOString(), "2099-01-03T00:00:00.000Z");
  assert.equal(f.state.source.payoutStatus, "BLOCKED");
  assert.equal(f.state.source.expectedGrossAmount, 20000n);
  assert.equal(f.state.source.confirmedGrossAmount, 20000n);
  assert.equal(f.state.decision.status, "EXECUTED");
  assert.deepEqual(f.state.originalPayoutSnapshot, original);
  assert.equal(f.state.contributionDueAt.toISOString(), contribution);
  const counts = [f.state.audits.length, f.state.notices.length, f.controls.preflights];
  assert.deepEqual(await f.apply(), result);
  assert.deepEqual(await f.prepare(), result);
  assert.deepEqual([f.state.audits.length, f.state.notices.length, f.controls.preflights], counts);
  assert.equal(
    (await f.service.readForDecision("maker", "tnt_test", "tnd_test", context))?.publicReference,
    result.publicReference,
  );
});
void test("the independent plan proposer may prepare but cannot approve their own new dossier", async () => {
  const f = setup();
  const prepared = await f.service.prepare("proposer", "tnt_test", "tnd_test", {
    ...context,
    note: "Préparation du report proposé",
    expectedSnapshotHash: payload.snapshotHash,
  });
  assert.equal(prepared.status, "PENDING_REVIEW");
  await assert.rejects(
    f.service.review("proposer", "tnt_test", prepared.publicReference, "COMPLIANCE", {
      ...f.input(),
      approve: true,
    }),
    /independent/,
  );
});
void test("maker, proposer, beneficiaries and reused reviewer identities cannot supply fresh approvals", async () => {
  const f = setup();
  await f.prepare();
  assert.ok(f.state.row);
  const ref = f.state.row.publicReference;
  for (const actor of ["maker", "proposer", "payer"])
    await assert.rejects(
      f.service.review(actor, "tnt_test", ref, "COMPLIANCE", { ...f.input(), approve: true }),
      /independent/,
    );
  await assert.rejects(
    f.service.review("fraud", "tnt_test", ref, "FRAUD", { ...f.input(), approve: true }),
    /out of order/,
  );
  await f.service.review("compliance", "tnt_test", ref, "COMPLIANCE", {
    ...f.input(),
    approve: true,
  });
  await assert.rejects(
    f.service.review("compliance", "tnt_test", ref, "FRAUD", { ...f.input(), approve: true }),
  );
  await assert.rejects(f.apply(), /two new reviews/);
});
void test("revoked permissions, missing migration, stale displayed hash and changed finance fail closed", async () => {
  const missing = setup();
  missing.controls.schema = false;
  await assert.rejects(missing.prepare(), /migration/);
  assert.equal(missing.state.row, null);
  const f = setup();
  await f.approve();
  assert.ok(f.state.row);
  await assert.rejects(
    f.service.apply("executor", "tnt_test", f.state.row.publicReference, {
      ...f.input(),
      expectedSnapshotHash: "b".repeat(64),
    }),
    /changed/,
  );
  f.controls.deniedActor = "compliance";
  await assert.rejects(f.apply(), /permission/);
  f.controls.deniedActor = "";
  f.controls.financialValid = false;
  await assert.rejects(f.apply(), /financial/);
  f.controls.financialValid = true;
  f.controls.reviewEvidence = false;
  await assert.rejects(f.apply(), /evidence/);
  assert.equal(f.state.source.dueAt.toISOString(), payload.previousDueAt);
  assert.equal(f.state.row.status, "APPROVED");
});
void test("failed date claim, application claim, consent claim, audit or notification roll back the entire report", async () => {
  for (const failure of ["round", "application", "decision", "audit", "notification"]) {
    const f = setup();
    await f.approve();
    const before = structuredClone(f.state);
    f.controls.fail = failure;
    await assert.rejects(f.apply());
    assert.deepEqual(f.state, before);
  }
  const retry = setup();
  retry.controls.conflicts = 2;
  await retry.approve();
  await retry.apply();
  assert.equal(retry.state.notices.length, 2);
});
void test("refused new review remains terminal and never alters the calendar", async () => {
  const f = setup();
  await f.prepare();
  assert.ok(f.state.row);
  f.controls.financialValid = false;
  const rejected = await f.service.review(
    "compliance",
    "tnt_test",
    f.state.row.publicReference,
    "COMPLIANCE",
    { ...f.input(), approve: false },
  );
  assert.equal(rejected.status, "REJECTED");
  await assert.rejects(f.apply());
  assert.equal(f.state.source.dueAt.toISOString(), payload.previousDueAt);
  assert.equal(f.state.notices.length, 0);
});
