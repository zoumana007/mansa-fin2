import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { TontineRefundService } from "../src/tontine/tontine-refund.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import type { TontinePayoutService } from "../src/tontine/tontine-payout.service.js";
import type { NotificationService } from "../src/notification/notification.service.js";
import { TONTINE_REFUND_FORMULA } from "../src/tontine/tontine-refund-formula.js";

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
    fundProtection: { sourceRoundNumber: 1 },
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
    reviewNotice: null as Date | null,
    automaticEnabled: false,
    active: true,
    auditFails: false,
    claim: true,
    owner: "recipient",
    assessmentFails: false,
    notificationFails: false,
    conflicts: 0,
    members: ["creator", "recipient"],
    decision: null as null | {
      id: string;
      publicReference: string;
      tontineId: string;
      status: string;
      payload: unknown;
      quorumRule: unknown;
      expiresAt: Date;
      tontine: { members: { userId: string }[] };
    },
    votes: [] as { voterUserId: string; choice: string }[],
  };
  const db = {
    tontine: {
      findFirst: (input: {
        where: { creatorUserId?: string; countryCode?: string; environment?: string };
      }) =>
        Promise.resolve(
          (input.where.creatorUserId !== undefined &&
            (input.where.creatorUserId !== "creator" || !state.members.includes("creator"))) ||
            (input.where.countryCode !== undefined && input.where.countryCode !== "ML") ||
            (input.where.environment !== undefined && input.where.environment !== "SANDBOX")
            ? null
            : {
                id: "group",
                countryCode: "ML",
                environment: "SANDBOX",
                members: state.members.map((userId) => ({ userId })),
                governancePolicy: {
                  refundOperations: {
                    version: 1,
                    mode: state.mode,
                    automaticExecutionEnabled: state.automaticEnabled,
                    ...(state.mode === "AUTOMATIC" ? { formula: TONTINE_REFUND_FORMULA } : {}),
                  },
                },
              },
        ),
    },
    tontineContribution: {
      findFirst: () => Promise.resolve({ id: "contribution", member: { userId: state.owner } }),
    },
    user: { findFirst: () => Promise.resolve(state.active ? { id: "active" } : null) },
    tontineDecision: {
      findFirst: (input: {
        where: {
          tontine?: {
            countryCode: string;
            environment: string;
            members: { some: { userId: string } };
          };
        };
      }) =>
        Promise.resolve(
          state.decision === null ||
            (input.where.tontine !== undefined &&
              (input.where.tontine.countryCode !== "ML" ||
                input.where.tontine.environment !== "SANDBOX" ||
                !state.members.includes(input.where.tontine.members.some.userId)))
            ? null
            : {
                ...state.decision,
                votes: state.votes,
                tontine: { members: state.members.map((userId) => ({ userId })) },
              },
        ),
      create: (input: {
        data: {
          publicReference: string;
          tontineId: string;
          status: string;
          payload: unknown;
          quorumRule: unknown;
          expiresAt: Date;
        };
      }) => {
        state.decision = {
          ...input.data,
          id: "decision",
          tontine: { members: state.members.map((userId) => ({ userId })) },
        };
        return Promise.resolve(state.decision);
      },
      updateMany: (input: { data: { status: string } }) => {
        if (state.decision === null || !state.claim) return Promise.resolve({ count: 0 });
        state.decision.status = input.data.status;
        return Promise.resolve({ count: 1 });
      },
    },
    tontineDecisionVote: {
      upsert: (input: { create: { voterUserId: string; choice: string } }) => {
        const old = state.votes.find((vote) => vote.voterUserId === input.create.voterUserId);
        if (old) old.choice = input.create.choice;
        else state.votes.push(input.create);
        return Promise.resolve({});
      },
      findMany: () => Promise.resolve(state.votes),
    },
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
      findFirst: () =>
        Promise.resolve(state.reviewNotice === null ? null : { createdAt: state.reviewNotice }),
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
    {
      createWithClient: () => {
        if (state.notificationFails) throw new Error("Notification failure");
        return Promise.resolve({});
      },
    } as unknown as NotificationService,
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

async function consentFixture(automatic = false) {
  const fixture = setup();
  if (automatic) {
    fixture.state.mode = "AUTOMATIC";
    fixture.state.automaticEnabled = true;
  }
  const prepared = automatic
    ? await fixture.service.prepareAutomatic("maker", "tnt_test", "tnc_test", {
        ...fixture.context,
        note: fixture.input.note,
        idempotencyKey: fixture.input.idempotencyKey,
      })
    : await fixture.prepare();
  await fixture.service.review(
    "compliance",
    "tnt_test",
    prepared.publicReference,
    fixture.context,
    "COMPLIANCE",
    true,
    "Contrôle conformité",
  );
  await fixture.service.review(
    "fraud",
    "tnt_test",
    prepared.publicReference,
    fixture.context,
    "FRAUD",
    true,
    "Contrôle fraude",
  );
  const decision = await fixture.service.proposeConsent(
    "creator",
    "tnt_test",
    prepared.publicReference,
    { ...fixture.context, expiresAt: new Date(Date.now() + 3600000).toISOString() },
  );
  return { ...fixture, decision, prepared };
}
void test("private instruction reads expose a historical automation notice without inferring payment or exposing identities", async () => {
  const fixture = setup();
  const row = await fixture.prepare();
  fixture.state.reviewNotice = new Date("2026-10-12T12:00:00.000Z");
  const result = await fixture.service.read(
    "compliance",
    "tnt_test",
    row.publicReference,
    fixture.context,
  );
  assert.deepEqual(result.automaticReviewNotice, {
    recordedAt: "2026-10-12T12:00:00.000Z",
    paymentStatus: "NOT_INFERRED",
  });
});
void test("formula-computed instruction still requires two independent reviews and all member votes before automation", async () => {
  const fixture = await consentFixture(true);
  assert.equal(fixture.prepared.amount, "10000");
  assert.equal(fixture.decision.status, "VOTING");
  await fixture.service.voteConsent("creator", "tnt_test", fixture.decision.publicReference, {
    ...fixture.context,
    choice: "APPROVE",
  });
  assert.equal(fixture.state.decision?.status, "VOTING");
  const result = await fixture.service.voteConsent(
    "recipient",
    "tnt_test",
    fixture.decision.publicReference,
    { ...fixture.context, choice: "APPROVE" },
  );
  assert.equal(result.status, "APPROVED");
  const instruction = await fixture.service.read(
    "fraud",
    "tnt_test",
    fixture.prepared.publicReference,
    fixture.context,
  );
  assert.equal(instruction.collectiveConsent?.approvals, 2);
  assert.equal(instruction.collectiveConsent.fundsReleased, false);
});
void test("automatic quote subtracts pending principal and sends unreconciled history to manual review", async () => {
  const fixture = setup();
  await fixture.prepare();
  fixture.state.mode = "AUTOMATIC";
  const quote = await fixture.service.automaticQuote(
    "compliance",
    "tnt_test",
    "tnc_test",
    fixture.context,
  );
  assert.equal(quote.amount, "4000");
  assert.equal(quote.executionAuthorized, false);
  fixture.assessment.checks.priorRefundTransactions = 1;
  const blocked = await fixture.service.automaticQuote(
    "compliance",
    "tnt_test",
    "tnc_test",
    fixture.context,
  );
  assert.equal(blocked.amount, null);
  assert.equal(blocked.eligible, false);
  assert.ok(blocked.manualReasons.includes("REFUND_HISTORY_REQUIRES_RECONCILIATION"));
});
void test("automatic preparation computes the principal server-side and replays the same immutable instruction", async () => {
  const fixture = setup();
  fixture.state.mode = "AUTOMATIC";
  fixture.state.automaticEnabled = true;
  const input = {
    ...fixture.context,
    note: "Principal selon la formule approuvée",
    idempotencyKey: "auto-refund-test-key",
  };
  const row = await fixture.service.prepareAutomatic("maker", "tnt_test", "tnc_test", input);
  assert.equal(row.amount, "10000");
  assert.equal(row.status, "PENDING_REVIEW");
  assert.deepEqual(
    await fixture.service.prepareAutomatic("maker", "tnt_test", "tnc_test", input),
    row,
  );
  assert.equal(fixture.state.rows.length, 1);
  await assert.rejects(
    fixture.service.prepareAutomatic("maker", "tnt_test", "tnc_test", {
      ...input,
      idempotencyKey: "another-auto-refund-key",
    }),
  );
  await assert.rejects(
    fixture.service.prepareAutomatic("maker", "tnt_test", "tnc_test", {
      ...input,
      amount: "1",
    } as never),
  );
});
void test("automatic preparation is opt-in and never upgrades historical inactive rules", async () => {
  const fixture = setup();
  fixture.state.mode = "AUTOMATIC";
  const input = {
    ...fixture.context,
    note: "Principal automatique",
    idempotencyKey: "auto-disabled-key",
  };
  await assert.rejects(fixture.service.prepareAutomatic("maker", "tnt_test", "tnc_test", input));
  assert.equal(fixture.state.rows.length, 0);
});
void test("operator reads expose bounded consent progress, not voter identities or released funds", async () => {
  const { service, state, prepared, context, decision } = await consentFixture();
  const pending = await service.read("compliance", "tnt_test", prepared.publicReference, context);
  assert.equal(pending.collectiveConsent?.status, "VOTING");
  assert.equal(pending.collectiveConsent.votesReceived, 0);
  await service.voteConsent("creator", "tnt_test", decision.publicReference, {
    ...context,
    choice: "APPROVE",
  });
  await service.voteConsent("recipient", "tnt_test", decision.publicReference, {
    ...context,
    choice: "APPROVE",
  });
  const approved = await service.read("fraud", "tnt_test", prepared.publicReference, context);
  assert.equal(approved.collectiveConsent?.approvals, 2);
  assert.equal(approved.collectiveConsent.fundsReleased, false);
  assert.doesNotMatch(JSON.stringify(approved.collectiveConsent), /creator|recipient|voterUserId/);
  state.votes.pop();
  await assert.rejects(
    service.read("fraud", "tnt_test", prepared.publicReference, context),
    /result is inconsistent/,
  );
});
void test("creator consent preview is scoped, audited, immutable and never claims release", async () => {
  const { service, prepared, state } = await consentFixture();
  const before = structuredClone(state.rows);
  const result = await service.previewConsent("creator", "tnt_test", prepared.publicReference);
  assert.equal(result.payload.amount, "6000");
  assert.equal(result.payload.countryCode, "ML");
  assert.equal(result.payload.environment, "SANDBOX");
  assert.equal(result.executionAvailable, false);
  assert.equal(result.fundsReleased, false);
  assert.deepEqual(state.rows, before);
  await assert.rejects(
    service.previewConsent("recipient", "tnt_test", prepared.publicReference),
    /active creator/,
  );
  state.owner = "changed";
  await assert.rejects(
    service.previewConsent("creator", "tnt_test", prepared.publicReference),
    /beneficiary/,
  );
});
void test("refund consent requires all frozen voters and never releases funds", async () => {
  const { service, context, decision, state } = await consentFixture();
  assert.equal(
    (
      await service.voteConsent("creator", "tnt_test", decision.publicReference, {
        ...context,
        choice: "APPROVE",
      })
    ).status,
    "VOTING",
  );
  const result = await service.voteConsent("recipient", "tnt_test", decision.publicReference, {
    ...context,
    choice: "APPROVE",
  });
  assert.equal(result.status, "APPROVED");
  assert.equal(result.fundsReleased, false);
  assert.equal(result.executionAvailable, false);
  assert.equal(state.rows[0]?.status, "APPROVED");
  await assert.rejects(
    service.voteConsent("recipient", "tnt_test", decision.publicReference, {
      ...context,
      choice: "APPROVE",
    }),
  );
});
void test("refund consent rejects abstention, freezes electorate and expires", async () => {
  for (const scenario of ["ABSTAIN", "ELECTORATE", "EXPIRED"] as const) {
    const { service, context, decision, state } = await consentFixture();
    await service.voteConsent("creator", "tnt_test", decision.publicReference, {
      ...context,
      choice: "APPROVE",
    });
    assert.ok(state.decision);
    if (scenario === "ELECTORATE") state.members.push("new-member");
    if (scenario === "EXPIRED") state.decision.expiresAt = new Date(0);
    const operation = service.voteConsent("recipient", "tnt_test", decision.publicReference, {
      ...context,
      choice: "ABSTAIN",
    });
    if (scenario === "ELECTORATE") await assert.rejects(operation, /electorate changed/);
    else assert.equal((await operation).status, scenario === "EXPIRED" ? "EXPIRED" : "REJECTED");
  }
});
void test("final refund consent revalidates proof and rolls back a failed claim or audit", async () => {
  for (const scenario of [
    "AMOUNT",
    "OWNER",
    "POLICY",
    "ROUND",
    "CLAIM",
    "AUDIT",
    "NOTIFICATION",
  ] as const) {
    const { service, context, decision, state, assessment } = await consentFixture();
    await service.voteConsent("creator", "tnt_test", decision.publicReference, {
      ...context,
      choice: "APPROVE",
    });
    if (scenario === "AMOUNT") assessment.amounts.principal = "9999";
    if (scenario === "OWNER") state.owner = "someone-else";
    if (scenario === "POLICY") state.mode = "AUTOMATIC";
    if (scenario === "ROUND") assessment.fundProtection.sourceRoundNumber = 2;
    if (scenario === "CLAIM") state.claim = false;
    if (scenario === "AUDIT") state.auditFails = true;
    if (scenario === "NOTIFICATION") state.notificationFails = true;
    await assert.rejects(
      service.voteConsent("recipient", "tnt_test", decision.publicReference, {
        ...context,
        choice: "APPROVE",
      }),
    );
    assert.equal(state.decision?.status, "VOTING");
    assert.equal(state.votes.length, 1);
  }
});
void test("refund consent rejects non-creators, outsiders and cross-context votes", async () => {
  const { service, context, prepared, decision } = await consentFixture();
  await assert.rejects(
    service.proposeConsent("recipient", "tnt_test", prepared.publicReference, {
      ...context,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }),
    /active creator/,
  );
  await assert.rejects(
    service.voteConsent("outsider", "tnt_test", decision.publicReference, {
      ...context,
      choice: "APPROVE",
    }),
    /unavailable/,
  );
  await assert.rejects(
    service.voteConsent("creator", "tnt_test", decision.publicReference, {
      ...context,
      countryCode: "FR",
      choice: "APPROVE",
    }),
    /unavailable/,
  );
  await assert.rejects(
    service.voteConsent("creator", "tnt_test", decision.publicReference, {
      ...context,
      environment: "production",
      choice: "APPROVE",
    }),
    /unavailable/,
  );
});
void test("refund consent cannot be proposed before review or duplicated", async () => {
  const initial = setup();
  const prepared = await initial.prepare();
  await assert.rejects(
    initial.service.proposeConsent("creator", "tnt_test", prepared.publicReference, {
      ...initial.context,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }),
    /both independent reviews/,
  );
  const { service, context, prepared: approved } = await consentFixture();
  await assert.rejects(
    service.proposeConsent("creator", "tnt_test", approved.publicReference, {
      ...context,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }),
    /already exists/,
  );
});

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
  assert.deepEqual(await service.read("compliance", "tnt_test", first.publicReference, context), {
    ...first,
    collectiveConsent: null,
    automaticReviewNotice: null,
  });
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

void test("refund preparation and votes require MFA; execution remains outside the review controller", async () => {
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
    /automatic-refund-instructions"\)\s+@RequireMfa\(\)\s+@RequirePermissions\(TONTINE_PERMISSIONS.complianceReview\)/,
  );
  assert.match(
    source,
    /refundReference\/fraud-review"\)\s+@RequireMfa\(\)\s+@RequirePermissions\(TONTINE_PERMISSIONS.fraudReview\)/,
  );
  assert.doesNotMatch(source, /@Post\("[^"\n]*refund[^"\n]*execute/);
  assert.match(source, /refundReference\/consent"\)\s+@RequireMfa\(\)/);
  assert.match(source, /decisionReference\/votes"\)\s+@RequireMfa\(\)/);
  const governance = await readFile(
    new URL("../src/tontine/tontine.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    governance,
    /\["REFUND_FUND_RELEASE", "REFUND_ROUND_REPLAN"\]\.includes\(\s*decision\.type,?\s*\)\s*\)\s+throw new ConflictException/,
  );
});
