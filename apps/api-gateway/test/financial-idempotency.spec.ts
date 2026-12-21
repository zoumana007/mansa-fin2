import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";
import {
  financialRequestFingerprint,
  requireIdempotencyKey,
  assertSameFinancialRequest,
  executeFinancialIdempotency,
} from "../src/database/financial-idempotency.js";

void test("financial header key is mandatory, bounded and never silently normalized", () => {
  for (const value of [undefined, "", " key", "key ", "a".repeat(151), ["key"], "a\nb"]) {
    assert.throws(() => requireIdempotencyKey(value), BadRequestException);
  }
  assert.equal(requireIdempotencyKey("payment-123"), "payment-123");
});

void test("invalid idempotency context is rejected before opening a transaction", async () => {
  const database = {
    $transaction: () => {
      throw new Error("Must not open a transaction");
    },
  };
  await assert.rejects(
    executeFinancialIdempotency(
      database as never,
      {
        userId: "invalid",
        route: "POST /v1/test",
        key: "key",
        request: {},
      },
      () => Promise.resolve({ status: 201, body: {} }),
    ),
    BadRequestException,
  );
});

void test("fingerprints ignore object ordering but preserve array order and exact amounts", () => {
  assert.equal(
    financialRequestFingerprint({ amount: "9007199254740993", currency: "XOF" }),
    financialRequestFingerprint({ currency: "XOF", amount: "9007199254740993" }),
  );
  assert.notEqual(
    financialRequestFingerprint({ amount: "9007199254740993" }),
    financialRequestFingerprint({ amount: "9007199254740994" }),
  );
  assert.notEqual(financialRequestFingerprint([1, 2]), financialRequestFingerprint([2, 1]));
  for (const value of [undefined, NaN, Infinity, 1.5, 9007199254740992, 1n, { x: undefined }]) {
    assert.throws(() => financialRequestFingerprint(value), BadRequestException);
  }
});

void test("same key with changed request is a conflict, not a replay", () => {
  const hash = financialRequestFingerprint({ amount: "10" });
  assert.doesNotThrow(() => {
    assertSameFinancialRequest(hash, hash);
  });
  assert.throws(() => {
    assertSameFinancialRequest(hash, financialRequestFingerprint({ amount: "11" }));
  }, ConflictException);
});

void test("a committed business conflict needs explicit opt-in; server errors never qualify", async () => {
  const context = {
    userId: "00000000-0000-4000-8000-000000000001",
    route: "POST /v1/test",
    key: "test-key",
    request: {},
  };
  let writes = 0;
  const database = {
    $executeRaw: () => {
      writes++;
      return Promise.resolve(1);
    },
    $queryRaw: () =>
      Promise.resolve([
        {
          request_hash: financialRequestFingerprint({}),
          state: "PENDING",
          response_status: null,
          response_body: null,
        },
      ]),
  };
  const prisma = {
    $transaction: (operation: (tx: unknown) => Promise<unknown>) => operation(database),
  };
  const expired = () => Promise.resolve({ status: 409, body: { message: "Expired" } });
  await assert.rejects(
    executeFinancialIdempotency(prisma as never, context, expired),
    BadRequestException,
  );
  writes = 0;
  assert.deepEqual(
    await executeFinancialIdempotency(prisma as never, context, expired, "Serializable", true),
    { status: 409, body: { message: "Expired" } },
  );
  assert.equal(writes, 2);
  await assert.rejects(
    executeFinancialIdempotency(
      prisma as never,
      context,
      () => Promise.resolve({ status: 500, body: {} }),
      "Serializable",
      true,
    ),
    BadRequestException,
  );
});
