import assert from "node:assert/strict";
import test from "node:test";
import { isProtectedLedgerBalanceViolation } from "../src/database/protected-ledger-balance.js";
import { isSerializationConflict } from "../src/database/serialization-retry.js";
import { executeFinancialIdempotency } from "../src/database/financial-idempotency.js";
import { ConflictException } from "@nestjs/common";

void test("only the exact PostgreSQL protected balance constraint is a business conflict", () => {
  const error = (code: string, message: string) => ({
    code: "P2010",
    meta: { driverAdapterError: { cause: { originalCode: code, originalMessage: message } } },
  });
  assert.equal(
    isProtectedLedgerBalanceViolation(
      error("23514", "protected ledger balance must not be negative"),
    ),
    true,
  );
  assert.equal(isProtectedLedgerBalanceViolation(error("23514", "unrelated constraint")), false);
  assert.equal(
    isProtectedLedgerBalanceViolation({
      cause: {
        kind: "postgres",
        originalCode: "23514",
        originalMessage: "protected ledger balance must not be negative",
      },
    }),
    true,
  );
  assert.equal(
    isProtectedLedgerBalanceViolation(
      error("40001", "protected ledger balance must not be negative"),
    ),
    false,
  );
  assert.equal(
    isProtectedLedgerBalanceViolation(new Error("protected ledger balance must not be negative")),
    false,
  );
});

void test("a protected balance rejection at commit is 409 and is not retried as a deadlock", async () => {
  let attempts = 0;
  const prisma = {
    $transaction: () => {
      attempts++;
      return Promise.reject(
        Object.assign(new Error("commit constraint"), {
          code: "P2010",
          meta: {
            driverAdapterError: {
              cause: {
                originalCode: "23514",
                originalMessage: "protected ledger balance must not be negative",
              },
            },
          },
        }),
      );
    },
  };
  await assert.rejects(
    executeFinancialIdempotency(
      prisma as never,
      {
        userId: "00000000-0000-4000-8000-000000000001",
        route: "POST /v1/payments/internal",
        key: "test-key",
        request: {},
      },
      () => Promise.resolve({ status: 201, body: {} }),
    ),
    ConflictException,
  );
  assert.equal(attempts, 1);
});

void test("confirmed PostgreSQL deadlocks are rolled-back retryable transaction conflicts", () => {
  assert.equal(isSerializationConflict({ code: "P2010", meta: { code: "40P01" } }), true);
  assert.equal(
    isSerializationConflict({
      code: "P2010",
      meta: { driverAdapterError: { cause: { originalCode: "40P01" } } },
    }),
    true,
  );
  assert.equal(isSerializationConflict({ code: "40P01" }), false);
  assert.equal(
    isSerializationConflict({ cause: { kind: "postgres", originalCode: "40P01" } }),
    true,
  );
});
