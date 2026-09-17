import assert from "node:assert/strict";
import test from "node:test";

import { ServicesService } from "../src/services/services.service.js";

void test("Services returns EMPTY without fabricating providers or public services when capability is allowed", async () => {
  const capabilities = {
    evaluateForClient: () =>
      Promise.resolve({
        allowed: true,
        backendEnabled: true,
        configVersion: 12,
        mode: "ENABLED",
        newOperationsEnabled: true,
        reasonCode: "ALLOWED",
        servicingEnabled: true,
        visible: true,
        clientPresentation: "STANDARD",
        clientMessage: null,
      }),
  };
  const service = new ServicesService(capabilities as never);
  const runtime = await service.getRuntime("user-1");

  assert.equal(runtime.state, "EMPTY");
  assert.equal(runtime.snapshot, null);
  assert.equal(runtime.capability.configVersion, 12);
});

void test("Services returns UNAVAILABLE when Control denies the capability", async () => {
  const capabilities = {
    evaluateForClient: () =>
      Promise.resolve({
        allowed: false,
        backendEnabled: false,
        configVersion: 13,
        mode: "DISABLED",
        newOperationsEnabled: false,
        reasonCode: "DISABLED",
        servicingEnabled: false,
        visible: false,
        clientPresentation: "CUSTOM_MESSAGE",
        clientMessage: "Services est indisponible pour ce compte.",
      }),
  };
  const service = new ServicesService(capabilities as never);
  const runtime = await service.getRuntime("user-1");

  assert.equal(runtime.state, "UNAVAILABLE");
  assert.equal(runtime.snapshot, null);
  assert.equal(runtime.message, "Services est indisponible pour ce compte.");
});
