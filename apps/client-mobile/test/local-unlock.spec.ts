import assert from "node:assert/strict";
import test from "node:test";
import { checkLocalUnlock, shouldLockClient } from "../src/services/local-unlock";

void test("only actual backgrounding locks client on native permission transitions", () => {
  assert.equal(shouldLockClient("background"), true);
  assert.equal(shouldLockClient("inactive"), false);
  assert.equal(shouldLockClient("active"), false);
});

void test("native refusal, unavailability and thrown errors never unlock the session", async () => {
  const adapter = {
    hasHardwareAsync: () => Promise.resolve(true),
    isEnrolledAsync: () => Promise.resolve(true),
    authenticateAsync: () => Promise.resolve({ success: false }),
  };
  assert.equal(await checkLocalUnlock(adapter), "denied");
  assert.equal(
    await checkLocalUnlock({ ...adapter, isEnrolledAsync: () => Promise.resolve(false) }),
    "unavailable",
  );
  assert.equal(
    await checkLocalUnlock({
      ...adapter,
      authenticateAsync: () => Promise.reject(new Error("native failure")),
    }),
    "unavailable",
  );
  assert.equal(
    await checkLocalUnlock({
      ...adapter,
      authenticateAsync: () => Promise.resolve({ success: true }),
    }),
    "unlocked",
  );
});
