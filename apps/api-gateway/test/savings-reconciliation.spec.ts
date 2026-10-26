import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { SavingsReconciliationService } from "../src/savings/savings-reconciliation.service.js";
import { SavingsReconciliationController } from "../src/savings/savings-reconciliation.controller.js";
import { MFA_REQUIRED_KEY, REQUIRED_PERMISSIONS_KEY } from "../src/security/access.decorators.js";
import { savingsMovementPosting } from "../src/savings/savings-movement.js";
import { ledgerPostingRequestHash } from "../src/ledger/ledger.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";

function fixture(kind: "withdrawal" | "ruleRun") {
  const instant = new Date("2026-01-31T12:00:00.000Z");
  const wallet = {
    ledgerAccountId: "savings",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
  };
  const vault = { id: "vault", wallet, ownerUserId: "owner" };
  const other = {
    ...wallet,
    id: "other",
    ledgerAccountId: "main",
    ownerType: "USER",
    ownerId: kind === "withdrawal" ? "member" : "owner",
    type: "MAIN",
  };
  const amount = 9007199254740993n;
  const withdrawal = {
    id: "request",
    vault,
    amount,
    destinationWalletId: "other",
    requesterUserId: "member",
    status: "PENDING",
    ledgerTransactionId: null as string | null,
    executedAt: null as Date | null,
    decidedAt: null as Date | null,
  };
  const run = {
    id: "run",
    scheduledAt: instant,
    status: "FAILED",
    ledgerTransactionId: null as string | null,
    completedAt: null as Date | null,
    failureCode: "RECONCILIATION_REQUIRED" as string | null,
    rule: {
      id: "rule",
      amount,
      vault,
      sourceWallet: other,
      nextExecutionAt: instant,
      completedOccurrences: 0,
      status: "PAUSED",
      frequency: "MONTHLY" as const,
      intervalDays: null,
      maxOccurrences: null as number | null,
      endsAt: null as Date | null,
    },
  };
  const expected = savingsMovementPosting(
    vault,
    other,
    amount,
    kind === "withdrawal"
      ? "savings:withdrawal-request:request"
      : `savings:rule:rule:${instant.toISOString()}`,
    kind === "withdrawal" ? "SAVINGS_VAULT_SHARED_WITHDRAWAL" : "SAVINGS_VAULT_RULE_FUND",
    kind === "withdrawal"
      ? "Retrait approuvé du coffre partagé"
      : "Alimentation automatique du coffre",
    kind === "withdrawal",
    instant,
  );
  const evidence = {
    id: "ledger",
    ...expected,
    requestHash: ledgerPostingRequestHash(expected),
    status: "POSTED",
    createdByUserId: "owner",
    precisionVersion: 1,
    effectiveAt: instant,
    postedAt: instant,
    journal: { code: "GENERAL" },
    entries: expected.entries.map((entry, index) => ({
      ...entry,
      amount: BigInt(entry.amount),
      fractionalAtoms: 0,
      status: "POSTED",
      currencyCode: "XOF",
      sequence: index + 1,
    })),
  };
  const state = {
    evidence: evidence as typeof evidence | null,
    missing: false,
    unavailable: false,
  };
  const queries: unknown[] = [];
  const database = {
    clientSavingsVaultWithdrawalRequest: {
      findUnique: () => Promise.resolve(state.missing ? null : withdrawal),
    },
    clientSavingsRuleRun: {
      findUnique: () => Promise.resolve(state.missing ? null : run),
      findFirst: () => Promise.resolve({ scheduledAt: instant }),
    },
    wallet: { findUnique: () => Promise.resolve(other) },
    ledgerTransaction: {
      findUnique: (query: unknown) => {
        if (state.unavailable) throw new Error("Database unavailable");
        queries.push(query);
        return Promise.resolve(state.evidence);
      },
    },
  };
  const prisma = {
    $transaction: async (read: (client: typeof database) => Promise<unknown>, options: unknown) => {
      assert.deepEqual(options, { isolationLevel: "RepeatableRead" });
      return read(database);
    },
  } as unknown as PrismaService;
  const service = new SavingsReconciliationService(prisma);
  return { state, evidence, withdrawal, run, other, queries, inspect: () => service[kind]("id") };
}

void test("operator inspection requires MFA and existing Ledger audit permission", () => {
  assert.equal(Reflect.getMetadata(MFA_REQUIRED_KEY, SavingsReconciliationController), true);
  assert.deepEqual(Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, SavingsReconciliationController), [
    "ledger.audit.read",
  ]);
});

for (const kind of ["withdrawal", "ruleRun"] as const) {
  void test(`${kind}: technical failure is not converted to absent proof`, async () => {
    const f = fixture(kind);
    f.state.unavailable = true;
    await assert.rejects(f.inspect(), /Database unavailable/);
  });
  void test(`${kind}: orphan posting is confirmed but never silently repaired or posted again`, async () => {
    const f = fixture(kind);
    const before = JSON.stringify({ withdrawal: f.withdrawal, run: f.run }, (_, value: unknown) =>
      typeof value === "bigint" ? value.toString() : value,
    );
    const result = await f.inspect();
    assert.equal(result.proof, "CONFIRMED");
    assert.equal(result.requiresReview, true);
    assert.equal(result.canRepairAutomatically, false);
    assert.equal(result.amount, "9007199254740993");
    assert.equal(
      JSON.stringify({ withdrawal: f.withdrawal, run: f.run }, (_, value: unknown) =>
        typeof value === "bigint" ? value.toString() : value,
      ),
      before,
    );
    const json = JSON.stringify(result);
    for (const secret of [
      "requestHash",
      "idempotencyKey",
      "destinationWalletId",
      "createdByUserId",
      "ledgerAccountId",
    ])
      assert.ok(!json.includes(secret));
    assert.ok(JSON.stringify(f.queries).includes("environment_createdByUserId_idempotencyKey"));
  });
  void test(`${kind}: missing and corrupt evidence never confirms an operation`, async () => {
    const f = fixture(kind);
    f.state.evidence = null;
    assert.equal((await f.inspect()).proof, "ABSENT");
    f.state.evidence = f.evidence;
    const first = f.evidence.entries[0];
    assert.ok(first);
    first.fractionalAtoms = 1;
    assert.equal((await f.inspect()).proof, "MISMATCH");
    first.fractionalAtoms = 0;
    f.other.ownerId = "foreign";
    assert.equal((await f.inspect()).proof, "MISMATCH");
    f.state.missing = true;
    await assert.rejects(f.inspect(), /not found/);
  });
}

void test("withdrawal: only complete state with exact linked proof is consistent", async () => {
  const f = fixture("withdrawal");
  f.withdrawal.status = "EXECUTED";
  f.withdrawal.ledgerTransactionId = "ledger";
  f.withdrawal.executedAt = new Date();
  f.withdrawal.decidedAt = new Date();
  assert.equal((await f.inspect()).requiresReview, false);
  f.withdrawal.ledgerTransactionId = "foreign";
  assert.equal((await f.inspect()).requiresReview, true);
  f.state.evidence = null;
  assert.equal((await f.inspect()).requiresReview, true);
});

void test("rule: exact occurrence, linkage and advanced cursor are separately checked", async () => {
  const f = fixture("ruleRun");
  f.run.status = "COMPLETED";
  f.run.ledgerTransactionId = "ledger";
  f.run.completedAt = new Date();
  f.run.failureCode = null;
  f.run.rule.completedOccurrences = 1;
  assert.equal((await f.inspect()).requiresReview, true);
  f.run.rule.nextExecutionAt = new Date("2026-02-28T12:00:00Z");
  assert.equal((await f.inspect()).requiresReview, false);
  f.evidence.effectiveAt = new Date("2026-02-01T12:00:00Z");
  assert.equal((await f.inspect()).proof, "MISMATCH");
});

void test("terminal cursor requires genuine contractual exhaustion, not an excessive count or late occurrence", async () => {
  const f = fixture("ruleRun");
  f.run.status = "COMPLETED";
  f.run.ledgerTransactionId = "ledger";
  f.run.completedAt = new Date();
  f.run.failureCode = null;
  f.run.rule.status = "COMPLETED";
  f.run.rule.completedOccurrences = 1;
  f.run.rule.maxOccurrences = 1;
  assert.equal((await f.inspect()).requiresReview, false);
  f.run.rule.completedOccurrences = 2;
  assert.equal((await f.inspect()).requiresReview, true);
  f.run.rule.completedOccurrences = 1;
  f.run.rule.endsAt = new Date("2026-01-01T00:00:00Z");
  assert.equal((await f.inspect()).requiresReview, true);
});
