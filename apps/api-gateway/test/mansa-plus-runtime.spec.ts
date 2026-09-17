import assert from "node:assert/strict";
import test from "node:test";

import { MansaPlusService } from "../src/mansa-plus/mansa-plus.service.js";

void test("Mansa+ returns EMPTY without fabricating content when capability is allowed", async () => {
  const capabilities = {
    evaluateForClient: () =>
      Promise.resolve({
        allowed: true,
        backendEnabled: true,
        configVersion: 7,
        mode: "ENABLED",
        newOperationsEnabled: true,
        reasonCode: "ALLOWED",
        servicingEnabled: true,
        visible: true,
        clientPresentation: "STANDARD",
        clientMessage: null,
      }),
  };
  const service = new MansaPlusService(capabilities as never);
  const runtime = await service.getRuntime("user-1");

  assert.equal(runtime.state, "EMPTY");
  assert.equal(runtime.snapshot, null);
  assert.equal(runtime.capability.configVersion, 7);
});

void test("Mansa+ returns UNAVAILABLE when Control denies the capability", async () => {
  const capabilities = {
    evaluateForClient: () =>
      Promise.resolve({
        allowed: false,
        backendEnabled: false,
        configVersion: 8,
        mode: "DISABLED",
        newOperationsEnabled: false,
        reasonCode: "DISABLED",
        servicingEnabled: false,
        visible: false,
        clientPresentation: "CUSTOM_MESSAGE",
        clientMessage: "Mansa+ est indisponible pour ce compte.",
      }),
  };
  const service = new MansaPlusService(capabilities as never);
  const runtime = await service.getRuntime("user-1");

  assert.equal(runtime.state, "UNAVAILABLE");
  assert.equal(runtime.snapshot, null);
  assert.equal(runtime.message, "Mansa+ est indisponible pour ce compte.");
});
