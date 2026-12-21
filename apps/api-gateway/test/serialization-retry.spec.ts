import assert from "node:assert/strict";
import test from "node:test";
import {
  isSerializationConflict,
  withSerializationRetry,
} from "../src/database/serialization-retry.js";

const conflict = Object.assign(new Error("serialization failure"), {
  code: "P2010",
  meta: { code: "40001", message: "serialization failure" },
});
void test("raw PostgreSQL serialization failures are recognized without retrying other SQL errors", () => {
  assert.equal(isSerializationConflict(conflict), true);
  assert.equal(
    isSerializationConflict({
      code: "P2010",
      meta: { driverAdapterError: { cause: { originalCode: "40001", kind: "postgres" } } },
    }),
    true,
  );
  assert.equal(
    isSerializationConflict({
      code: "P2010",
      meta: { driverAdapterError: { cause: { originalCode: "P0001" } } },
    }),
    false,
  );
  assert.equal(isSerializationConflict({ code: "P2010", meta: { code: "P0001" } }), false);
  assert.equal(isSerializationConflict({ code: "P2010", meta: { code: "23505" } }), false);
  assert.equal(isSerializationConflict({ message: "40001" }), false);
});
void test("raw conflicts are retried at most twice and other failures are propagated", async () => {
  let attempts = 0;
  assert.equal(
    await withSerializationRetry(() => {
      return ++attempts < 3 ? Promise.reject(conflict) : Promise.resolve("done");
    }),
    "done",
  );
  assert.equal(attempts, 3);
  attempts = 0;
  await assert.rejects(
    withSerializationRetry(() => {
      attempts++;
      return Promise.reject(conflict);
    }),
  );
  assert.equal(attempts, 3);
  attempts = 0;
  await assert.rejects(
    withSerializationRetry(() => {
      attempts++;
      return Promise.reject(new Error("business failure"));
    }),
    /business failure/,
  );
  assert.equal(attempts, 1);
});
