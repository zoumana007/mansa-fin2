import assert from "node:assert/strict";
import test from "node:test";

import { serializeBigInts } from "../src/http/bigint-json.interceptor.js";

void test("API serialization converts nested monetary bigint values without losing precision", () => {
  const occurredAt = new Date("2026-09-17T00:00:00.000Z");
  const result = serializeBigInts({
    amount: 9_007_199_254_740_993n,
    nested: [{ fee: 125n, occurredAt }],
    nullable: null,
  }) as { amount: string; nested: { fee: string; occurredAt: Date }[] };

  const [nested] = result.nested;
  assert.ok(nested);
  assert.equal(result.amount, "9007199254740993");
  assert.equal(nested.fee, "125");
  assert.equal(nested.occurredAt, occurredAt);
  assert.doesNotThrow(() => JSON.stringify(result));
});

void test("API serialization does not reinterpret binary values or custom objects", () => {
  class Reference {
    constructor(readonly amount: bigint) {}
  }
  const bytes = new Uint8Array([1, 2, 3]);
  const reference = new Reference(10n);
  const result = serializeBigInts({ bytes, reference }) as {
    bytes: Uint8Array;
    reference: Reference;
  };
  assert.equal(result.bytes, bytes);
  assert.equal(result.reference, reference);
});
