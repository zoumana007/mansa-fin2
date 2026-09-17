import assert from "node:assert/strict";
import test from "node:test";

import { getCardsRuntime, parseCardsRuntime } from "../src/api/cards";
import type { ClientSession } from "../src/api/client-session";

const capability = {
  allowed: true,
  backendEnabled: true,
  configVersion: 3,
  mode: "ENABLED",
  newOperationsEnabled: true,
  reasonCode: "ALLOWED",
  servicingEnabled: true,
  visible: true,
  clientPresentation: "STANDARD",
  clientMessage: null,
};

const session: ClientSession = {
  accessToken: "token",
  apiBaseUrl: "https://api.example.test/",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};

test("cards runtime accepts truthful empty state", () => {
  const parsed = parseCardsRuntime({
    schemaVersion: 1,
    state: "EMPTY",
    capability,
    issuerConnected: false,
    products: [],
    cards: [],
    message: "Aucun émetteur connecté.",
  });
  assert.equal(parsed.state, "EMPTY");
  assert.equal(parsed.issuerConnected, false);
});

test("cards runtime rejects cards when no issuer is connected", () => {
  assert.throws(() => parseCardsRuntime({
    schemaVersion: 1,
    state: "READY",
    capability,
    issuerConnected: false,
    products: [],
    cards: [{
      cardId: "card-1",
      productId: "product-1",
      productVersion: 1,
      displayName: "Mansa Virtual",
      cardType: "VIRTUAL",
      last4: "1234",
      networkName: "Network",
      state: "ACTIVE",
      expiryLabel: null,
      fundingWalletId: session.payerWalletId,
      controls: ["FREEZE"],
      sensitiveDataAvailable: false,
    }],
    message: "ready",
  }));
});

test("cards runtime rejects invalid last4 and unknown controls", () => {
  assert.throws(() => parseCardsRuntime({
    schemaVersion: 1,
    state: "READY",
    capability,
    issuerConnected: true,
    products: [],
    cards: [{
      cardId: "card-1",
      productId: "product-1",
      productVersion: 1,
      displayName: "Mansa Virtual",
      cardType: "VIRTUAL",
      last4: "12X4",
      networkName: "Network",
      state: "ACTIVE",
      expiryLabel: null,
      fundingWalletId: session.payerWalletId,
      controls: ["EXPORT_PAN"],
      sensitiveDataAvailable: false,
    }],
    message: "ready",
  }));
});

test("cards client calls authenticated runtime endpoint", async () => {
  let url = "";
  let authorization = "";
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    authorization = new Headers(init?.headers).get("authorization") ?? "";
    return new Response(JSON.stringify({
      schemaVersion: 1,
      state: "EMPTY",
      capability,
      issuerConnected: false,
      products: [],
      cards: [],
      message: "Aucun émetteur connecté.",
    }), { status: 200, headers: { "content-type": "application/json" } });
  };

  await getCardsRuntime(session, fetcher);
  assert.equal(url, "https://api.example.test/v1/cards/runtime");
  assert.equal(authorization, "Bearer token");
});
