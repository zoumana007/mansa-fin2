import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { validate } from "class-validator";
import { SavingsReconciliationController } from "../src/savings/savings-reconciliation.controller.js";
import { SavingsReconciliationReviewService } from "../src/savings/savings-reconciliation-review.service.js";
import { REQUIRED_PERMISSIONS_KEY, MFA_REQUIRED_KEY } from "../src/security/access.decorators.js";
import { evidenceHash } from "../src/savings/savings-reconciliation.service.js";
import {
  ProposeSavingsReviewDto,
  DecideSavingsReviewDto,
} from "../src/savings/dto/savings-reconciliation.dto.js";

void test("review writes require separate permissions plus Ledger audit and inherited MFA", () => {
  assert.equal(Reflect.getMetadata(MFA_REQUIRED_KEY, SavingsReconciliationController), true);
  for (const [method, permission] of [
    ["propose", "savings.reconciliation.propose"],
    ["decide", "savings.reconciliation.decide"],
  ] as const) {
    const handler: unknown = Object.getOwnPropertyDescriptor(
      SavingsReconciliationController.prototype,
      method,
    )?.value;
    assert.ok(typeof handler === "function");
    assert.deepEqual(Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, handler), [
      "ledger.audit.read",
      permission,
    ]);
  }
});

void test("private evidence fingerprints are key-order stable, exact and sensitive to hidden state", () => {
  const left = {
    amount: 9007199254740993n,
    rule: { count: 1, next: new Date("2026-01-31T12:00:00Z") },
  };
  assert.equal(
    evidenceHash(left),
    evidenceHash({
      rule: { next: new Date("2026-01-31T12:00:00Z"), count: 1 },
      amount: 9007199254740993n,
    }),
  );
  assert.notEqual(evidenceHash(left), evidenceHash({ ...left, amount: 9007199254740992n }));
  assert.notEqual(evidenceHash(left), evidenceHash({ ...left, rule: { ...left.rule, count: 2 } }));
});

void test("review inputs reject non-UUID targets, unsupported kind and non-boolean decision", async () => {
  assert.ok(
    (
      await validate(
        Object.assign(new ProposeSavingsReviewDto(), {
          kind: "OTHER",
          operationId: "wrong",
          reason: "valid reason",
        }),
      )
    ).length >= 2,
  );
  assert.ok(
    (
      await validate(
        Object.assign(new DecideSavingsReviewDto(), { approved: "true", reason: "valid reason" }),
      )
    ).length > 0,
  );
  assert.equal(
    (
      await validate(
        Object.assign(new DecideSavingsReviewDto(), { approved: false, reason: "valid reason" }),
      )
    ).length,
    0,
  );
});

void test("service rejects blank reasons and ambiguous decisions before database access", () => {
  const service = new SavingsReconciliationReviewService({} as never, {} as never);
  for (const reason of ["     ", "abc", "x".repeat(1001)]) {
    assert.throws(() => service.propose("WITHDRAWAL", "id", "actor", reason), /reason/);
    assert.throws(() => service.decide("id", "actor", true, reason), /reason/);
  }
  assert.throws(() => service.decide("id", "actor", "true" as never, "valid reason"), /Explicit/);
});
