import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { TontinePayoutService } from "../src/tontine/tontine-payout.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import type { LedgerService } from "../src/ledger/ledger.service.js";
import type { NotificationService } from "../src/notification/notification.service.js";

function setup() {
  const state = {
    policy: { requireUnanimousAcceptance: true } as Record<string, unknown>,
    status: "DRAFT",
    accepted: 0,
    audits: [] as unknown[],
    claim: 1,
    failAudit: false,
    available: true,
  };
  const database = {
    tontine: {
      findFirst: (input: { where: { countryCode: string; environment: string } }) => {
        assert.equal(input.where.countryCode, "ML");
        assert.equal(input.where.environment, "SANDBOX");
        return Promise.resolve(
          state.available
            ? { id: "group", status: state.status, governancePolicy: state.policy }
            : null,
        );
      },
      updateMany: (input: {
        data: { governancePolicy: Record<string, unknown> };
        where: { status: string };
      }) => {
        assert.equal(input.where.status, "DRAFT");
        if (state.claim === 1) state.policy = input.data.governancePolicy;
        return Promise.resolve({ count: state.claim });
      },
    },
    tontineMember: { count: () => Promise.resolve(state.accepted) },
    tontineAudit: {
      create: (input: unknown) => {
        if (state.failAudit) throw new Error("Audit failed");
        state.audits.push(input);
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    tontine: database.tontine,
    $transaction: async (run: (db: typeof database) => Promise<unknown>) => {
      const before = structuredClone(state);
      try {
        return await run(database);
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };
  const service = new TontinePayoutService(
    prisma as unknown as PrismaService,
    {} as LedgerService,
    {} as NotificationService,
  );
  const input = {
    mode: "MANUAL" as "MANUAL" | "AUTOMATIC",
    countryCode: "ML",
    environment: "SANDBOX",
    note: "Configuration validée",
  };
  return { state, service, input };
}

void test("refund modes persist without enabling financial execution and retries are idempotent", async () => {
  const { state, service, input } = setup();
  for (const mode of ["MANUAL", "AUTOMATIC"] as const) {
    const result = await service.configureRefundMode("operator", "tnt_test", { ...input, mode });
    assert.equal(result.mode, mode);
    assert.equal(result.automaticExecutionEnabled, false);
    assert.equal(result.readiness, "REFUND_EXECUTION_NOT_IMPLEMENTED");
    assert.equal(result.requiresApprovedFormula, false);
    assert.equal(
      result.formula?.code ?? null,
      mode === "AUTOMATIC" ? "ELIGIBLE_REMAINING_PRINCIPAL" : null,
    );
    assert.equal(state.policy.requireUnanimousAcceptance, true);
    assert.deepEqual(state.policy.refundOperations, result);
    assert.deepEqual(await service.refundMode("tnt_test", "ML", "SANDBOX"), result);
    const audits = state.audits.length;
    await service.configureRefundMode("operator", "tnt_test", { ...input, mode });
    assert.equal(state.audits.length, audits);
  }
  assert.equal(state.audits.length, 2);
});
void test("automatic execution requires explicit opt-in on unaccepted draft rules and binds the approved formula", async () => {
  const fixture = setup();
  const input = { ...fixture.input, mode: "AUTOMATIC" as const, enableAutomaticExecution: true };
  const result = await fixture.service.configureRefundMode("operator", "tnt_test", input);
  assert.equal(result.automaticExecutionEnabled, true);
  assert.equal(result.readiness, "AUTOMATIC_EXECUTION_CONFIGURED");
  assert.deepEqual(await fixture.service.refundMode("tnt_test", "ML", "SANDBOX"), result);
  assert.equal(fixture.state.audits.length, 1);
  fixture.state.accepted = 1;
  await assert.rejects(fixture.service.configureRefundMode("operator", "tnt_test", input));
  await assert.rejects(
    fixture.service.configureRefundMode("operator", "tnt_test", { ...input, mode: "MANUAL" }),
  );
});

void test("legacy policies default to manual and forged automatic enablement fails closed", async () => {
  const { state, service } = setup();
  assert.equal((await service.refundMode("tnt_test", "ML", "SANDBOX")).mode, "MANUAL");
  state.policy.refundOperations = {
    version: 1,
    mode: "AUTOMATIC",
    automaticExecutionEnabled: true,
  };
  await assert.rejects(service.refundMode("tnt_test", "ML", "SANDBOX"), /configuration is invalid/);
  assert.equal(state.audits.length, 0);
});
void test("legacy automatic groups are not upgraded and forged fee refund policies are refused", async () => {
  const { state, service, input } = setup();
  state.policy.refundOperations = {
    version: 1,
    mode: "AUTOMATIC",
    automaticExecutionEnabled: false,
  };
  const legacy = await service.refundMode("tnt_test", "ML", "SANDBOX");
  assert.equal(legacy.requiresApprovedFormula, true);
  assert.equal(legacy.formula, null);
  const configured = await service.configureRefundMode("operator", "tnt_test", {
    ...input,
    mode: "AUTOMATIC",
  });
  assert.ok(configured.formula);
  state.policy.refundOperations = {
    ...configured,
    formula: { ...configured.formula, refundFees: true },
  };
  await assert.rejects(service.refundMode("tnt_test", "ML", "SANDBOX"), /formula configuration/);
});

void test("accepted or activated rules and foreign contexts cannot be changed", async () => {
  for (const condition of ["active", "accepted", "foreign"] as const) {
    const { state, service, input } = setup();
    if (condition === "active") state.status = "ACTIVE";
    if (condition === "accepted") state.accepted = 1;
    if (condition === "foreign") state.available = false;
    await assert.rejects(service.configureRefundMode("operator", "tnt_test", input));
    assert.equal(state.audits.length, 0);
    assert.equal(state.policy.refundOperations, undefined);
  }
});

void test("invalid mode, lost claim and failed audit cannot publish a configuration", async () => {
  for (const condition of ["invalid", "claim", "audit"] as const) {
    const { state, service, input } = setup();
    if (condition === "invalid") input.mode = "INVALID" as typeof input.mode;
    if (condition === "claim") state.claim = 0;
    if (condition === "audit") state.failAudit = true;
    await assert.rejects(service.configureRefundMode("operator", "tnt_test", input));
    assert.equal(state.policy.refundOperations, undefined);
    assert.equal(state.audits.length, 0);
  }
});

void test("refund mode configuration requires authentication, MFA and compliance permission", async () => {
  const source = await readFile(
    new URL("../src/tontine/tontine.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /@RequireAuthenticated\(\)/);
  assert.match(
    source,
    /@Post\(":publicReference\/refund-mode"\)\s+@RequireMfa\(\)\s+@RequirePermissions\(TONTINE_PERMISSIONS.complianceReview\)/,
  );
});
