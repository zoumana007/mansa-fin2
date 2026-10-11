import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { TontineRefundService } from "../src/tontine/tontine-refund.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import type { TontinePayoutService } from "../src/tontine/tontine-payout.service.js";

function setup() {
  const assessment = {
    contributionReference: "tnc_test",
    tontineReference: "tnt_test",
    countryCode: "ML",
    environment: "SANDBOX",
    currencyCode: "XOF",
    originalPaymentVerified: true,
    amounts: {
      principal: "10000",
      charged: "11000",
      feesAndTaxes: "1000",
      authorizedRefundAmount: null,
    },
    hasReceivedTurn: false,
    checks: { unresolvedDisputes: 0, memberIncidents: 0, priorRefundTransactions: 0 },
    refundExecutionAvailable: false,
    requiresManualDecision: true,
    blockers: ["REFUND_EXECUTION_NOT_IMPLEMENTED"],
  };
  interface Row {
    id: string;
    publicReference: string;
    tontineId: string;
    contributionId: string;
    idempotencyKey: string;
    requestHash: string;
    amount: bigint;
    snapshot: unknown;
    snapshotHash: string;
    makerUserId: string;
    beneficiaryUserId: string;
    complianceReviewerId: string | null;
    fraudReviewerId: string | null;
    status: string;
    contribution: { publicReference: string };
  }
  const state = {
    rows: [] as Row[],
    audits: [] as unknown[],
    mode: "MANUAL",
    active: true,
    auditFails: false,
    claim: true,
    owner: "recipient",
    assessmentFails: false,
    conflicts: 0,
  };
  const db = {
    tontine: {
      findFirst: () =>
        Promise.resolve({
          id: "group",
          governancePolicy: {
            refundOperations: { version: 1, mode: state.mode, automaticExecutionEnabled: false },
          },
        }),
    },
    tontineContribution: {
      findFirst: () => Promise.resolve({ id: "contribution", member: { userId: state.owner } }),
    },
    user: { findFirst: () => Promise.resolve(state.active ? { id: "active" } : null) },
    tontineRefundInstruction: {
      findFirst: (input: { where: { publicReference?: string; idempotencyKey?: string } }) =>
        Promise.resolve(
          state.rows.find((row) =>
            input.where.publicReference
              ? row.publicReference === input.where.publicReference
              : row.idempotencyKey === input.where.idempotencyKey,
          ) ?? null,
        ),
      aggregate: () =>
        Promise.resolve({
          _sum: {
            amount: state.rows
              .filter((row) => row.status !== "REJECTED")
              .reduce((sum, row) => sum + row.amount, 0n),
          },
        }),
      create: (input: {
        data: Omit<
          Row,
          "id" | "status" | "complianceReviewerId" | "fraudReviewerId" | "contribution"
        >;
      }) => {
        const row = {
          ...input.data,
          id: `r${String(state.rows.length)}`,
          status: "PENDING_REVIEW",
          complianceReviewerId: null,
          fraudReviewerId: null,
          contribution: { publicReference: "tnc_test" },
        };
        state.rows.push(row);
        return Promise.resolve(row);
      },
      updateMany: (input: { where: { id: string }; data: Partial<Row> }) => {
        const row = state.rows.find((item) => item.id === input.where.id);
        if (!row || !state.claim) return Promise.resolve({ count: 0 });
        Object.assign(row, input.data);
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: {
      create: (input: unknown) => {
        if (state.auditFails) throw new Error("Audit failure");
        state.audits.push(input);
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    $transaction: async (
      run: (database: typeof db) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      if (state.conflicts > 0) {
        state.conflicts--;
        throw Object.assign(new Error("serialization"), { code: "P2034" });
      }
      const before = structuredClone(state);
      try {
        return await run(db);
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };
  const payouts = {
    refundAssessmentWithClient: () => {
      if (state.assessmentFails) throw new Error("Invalid original evidence");
      return Promise.resolve(structuredClone(assessment));
    },
  };
  const service = new TontineRefundService(
    prisma as unknown as PrismaService,
    payouts as unknown as TontinePayoutService,
  );
  const context = { countryCode: "ML", environment: "SANDBOX" };
  const input = {
    ...context,
    amount: "6000",
    note: "Principal autorisé",
    idempotencyKey: "refund-test-001",
  };
  const prepare = () => service.prepare("maker", "tnt_test", "tnc_test", input);
  return { state, assessment, service, context, input, prepare };
}

void test("manual instructions persist exact principal, freeze proof, and approvals never claim payment", async () => {
  const { state, service, context, prepare } = setup();
  const prepared = await prepare();
  assert.equal(prepared.amount, "6000");
  assert.equal(prepared.reason, "Principal autorisé");
  assert.equal(prepared.executionAvailable, false);
  const reference = prepared.publicReference;
  await service.review(
    "compliance",
    "tnt_test",
    reference,
    context,
    "COMPLIANCE",
    true,
    "Conformité validée",
  );
  const approved = await service.review(
    "fraud",
    "tnt_test",
    reference,
    context,
    "FRAUD",
    true,
    "Fraude validée",
  );
  assert.equal(approved.status, "APPROVED");
  assert.equal(approved.executionAvailable, false);
  assert.equal(state.rows.length, 1);
  assert.equal(state.audits.length, 3);
  assert.doesNotMatch(JSON.stringify(approved), /beneficiaryUserId|makerUserId/);
  await service.review("fraud", "tnt_test", reference, context, "FRAUD", true, "Replay");
  assert.equal(state.audits.length, 3);
});

void test("idempotency does not duplicate instructions and refuses different intent", async () => {
  const { state, prepare, input } = setup();
  const first = await prepare();
  assert.deepEqual(await prepare(), first);
  assert.equal(state.audits.length, 1);
  input.amount = "5000";
  await assert.rejects(prepare(), /idempotency/);
  assert.equal(state.rows.length, 1);
});

void test("private instruction reads are audited and missing references are unavailable", async () => {
  const { state, service, context, prepare } = setup();
  const first = await prepare();
  assert.deepEqual(
    await service.read("compliance", "tnt_test", first.publicReference, context),
    first,
  );
  assert.equal(state.audits.length, 2);
  await assert.rejects(service.read("compliance", "tnt_test", "missing", context));
  state.auditFails = true;
  await assert.rejects(service.read("compliance", "tnt_test", first.publicReference, context));
});

void test("cumulative instructions cannot exceed principal and automatic mode cannot enter manual workflow", async () => {
  const { state, prepare, input } = setup();
  await prepare();
  input.idempotencyKey = "refund-test-002";
  await assert.rejects(prepare(), /exceed/);
  input.amount = "4000";
  await prepare();
  assert.equal(state.rows.length, 2);
  const automatic = setup();
  automatic.state.mode = "AUTOMATIC";
  await assert.rejects(automatic.prepare(), /not selected/);
  assert.equal(automatic.state.rows.length, 0);
});

void test("maker, beneficiary, repeated reviewer and out-of-order fraud cannot approve", async () => {
  const { service, context, prepare } = setup();
  const { publicReference } = await prepare();
  for (const actor of ["maker", "recipient"])
    await assert.rejects(
      service.review(actor, "tnt_test", publicReference, context, "COMPLIANCE", true, "Approval"),
      /independent/,
    );
  await assert.rejects(
    service.review("fraud", "tnt_test", publicReference, context, "FRAUD", true, "Approval"),
    /no longer/,
  );
  await service.review(
    "compliance",
    "tnt_test",
    publicReference,
    context,
    "COMPLIANCE",
    true,
    "Approval",
  );
  await assert.rejects(
    service.review("compliance", "tnt_test", publicReference, context, "FRAUD", true, "Approval"),
    /independent/,
  );
});

void test("changed owner, position, hashes and unresolved incidents stop approval", async () => {
  for (const condition of ["owner", "position", "hash", "incident", "policy"] as const) {
    const { state, assessment, prepare, service, context } = setup();
    const { publicReference } = await prepare();
    if (condition === "owner") state.owner = "another";
    if (condition === "policy") state.mode = "AUTOMATIC";
    if (condition === "position") assessment.amounts.principal = "9000";
    if (condition === "hash") {
      const row = state.rows[0];
      assert.ok(row);
      row.snapshotHash = "bad";
    }
    if (condition === "incident")
      assessment.blockers.push("INCIDENT_OR_SUCCESSION_REVIEW_REQUIRED");
    await assert.rejects(
      service.review(
        "compliance",
        "tnt_test",
        publicReference,
        context,
        "COMPLIANCE",
        true,
        "Approval",
      ),
    );
    assert.equal(state.rows[0]?.status, "PENDING_REVIEW");
  }
});

void test("rejection remains possible after invalidated evidence and cannot be overwritten", async () => {
  const { state, service, context, prepare } = setup();
  const { publicReference } = await prepare();
  state.assessmentFails = true;
  await service.review(
    "compliance",
    "tnt_test",
    publicReference,
    context,
    "COMPLIANCE",
    false,
    "Preuve invalide",
  );
  assert.equal(state.rows[0]?.status, "REJECTED");
  await assert.rejects(
    service.review("other", "tnt_test", publicReference, context, "COMPLIANCE", true, "Approval"),
  );
});

void test("failed audits and lost claims rollback; only serialization conflicts are retried", async () => {
  const initial = setup();
  initial.state.auditFails = true;
  await assert.rejects(initial.prepare(), /Audit failure/);
  assert.equal(initial.state.rows.length, 0);
  for (const condition of ["audit", "claim"] as const) {
    const { state, service, context, prepare } = setup();
    const { publicReference } = await prepare();
    if (condition === "audit") state.auditFails = true;
    else state.claim = false;
    await assert.rejects(
      service.review(
        "compliance",
        "tnt_test",
        publicReference,
        context,
        "COMPLIANCE",
        true,
        "Approval",
      ),
    );
    assert.equal(state.rows[0]?.complianceReviewerId, null);
  }
  const retry = setup();
  retry.state.conflicts = 2;
  await retry.prepare();
  assert.equal(retry.state.rows.length, 1);
  const exhausted = setup();
  exhausted.state.conflicts = 3;
  await assert.rejects(exhausted.prepare(), /serialization/);
  assert.equal(exhausted.state.rows.length, 0);
});

void test("refund mutations require MFA and distinct phase permissions; no execution endpoint exists", async () => {
  const source = await readFile(
    new URL("../src/tontine/tontine.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /refund-instructions"\)\s+@RequireMfa\(\)\s+@RequirePermissions\(TONTINE_PERMISSIONS.complianceReview\)/,
  );
  assert.match(
    source,
    /refundReference\/fraud-review"\)\s+@RequireMfa\(\)\s+@RequirePermissions\(TONTINE_PERMISSIONS.fraudReview\)/,
  );
  assert.doesNotMatch(source, /@Post\("[^"\n]*refund[^"\n]*execute/);
});
