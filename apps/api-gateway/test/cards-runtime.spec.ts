import assert from "node:assert/strict";
import test from "node:test";

import { CardsService } from "../src/cards/cards.service.js";

void test("cards runtime stays EMPTY and issuer-free when capability is allowed but no issuer is connected", async () => {
  const capabilities = {
    evaluateForClient: () =>
      Promise.resolve({
        allowed: true,
        backendEnabled: true,
        configVersion: 11,
        mode: "ENABLED",
        newOperationsEnabled: true,
        reasonCode: "ALLOWED",
        servicingEnabled: true,
        visible: true,
        clientPresentation: "STANDARD",
        clientMessage: null,
      }),
  };
  const service = new CardsService(capabilities as never);
  const runtime = await service.getRuntime("user-1");

  assert.equal(runtime.state, "EMPTY");
  assert.equal(runtime.issuerConnected, false);
  assert.deepEqual(runtime.cards, []);
  assert.deepEqual(runtime.products, []);
});

void test("cards runtime honors Control denial", async () => {
  const capabilities = {
    evaluateForClient: () =>
      Promise.resolve({
        allowed: false,
        backendEnabled: false,
        configVersion: 12,
        mode: "DISABLED",
        newOperationsEnabled: false,
        reasonCode: "DISABLED",
        servicingEnabled: false,
        visible: false,
        clientPresentation: "CUSTOM_MESSAGE",
        clientMessage: "Cartes indisponibles pour ce compte.",
      }),
  };
  const service = new CardsService(capabilities as never);
  const runtime = await service.getRuntime("user-1");

  assert.equal(runtime.state, "UNAVAILABLE");
  assert.equal(runtime.message, "Cartes indisponibles pour ce compte.");
  assert.equal(runtime.issuerConnected, false);
});
