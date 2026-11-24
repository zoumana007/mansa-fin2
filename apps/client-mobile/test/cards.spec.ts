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

function activeVirtualCard(extra: Record<string, unknown> = {}) {
  return {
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
    ...extra,
  };
}

void test("cards runtime accepts truthful empty state", () => {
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

void test("cards projection removes private metadata and rejects ambiguous card identities", () => {
  const runtime = {
    schemaVersion: 1,
    state: "READY",
    capability: { ...capability, privateIssuerMetadata: "discard" },
    issuerConnected: true,
    products: [],
    cards: [activeVirtualCard({ internalIssuerReference: "discard" })],
    message: "ready",
    debug: "discard",
  };
  const result = parseCardsRuntime(runtime);
  assert.equal(result.cards[0]?.last4, "1234");
  assert.equal("internalIssuerReference" in result.cards[0], false);
  assert.equal("privateIssuerMetadata" in result.capability, false);
  assert.equal("debug" in result, false);
  assert.throws(() =>
    parseCardsRuntime({ ...runtime, cards: [...runtime.cards, ...runtime.cards] }),
  );
  assert.throws(() =>
    parseCardsRuntime({ ...runtime, capability: { ...capability, visible: false } }),
  );
});

void test("cards runtime rejects READY when no issuer is connected", () => {
  assert.throws(() =>
    parseCardsRuntime({
      schemaVersion: 1,
      state: "READY",
      capability,
      issuerConnected: false,
      products: [],
      cards: [],
      message: "ready",
    }),
  );
});

void test("cards runtime rejects cards when no issuer is connected", () => {
  assert.throws(() =>
    parseCardsRuntime({
      schemaVersion: 1,
      state: "READY",
      capability,
      issuerConnected: false,
      products: [],
      cards: [activeVirtualCard()],
      message: "ready",
    }),
  );
});

void test("cards runtime rejects invalid last4 and unknown controls", () => {
  assert.throws(() =>
    parseCardsRuntime({
      schemaVersion: 1,
      state: "READY",
      capability,
      issuerConnected: true,
      products: [],
      cards: [activeVirtualCard({ last4: "12X4", controls: ["EXPORT_PAN"] })],
      message: "ready",
    }),
  );
});

void test("cards runtime rejects raw PAN CVV and PIN fields", () => {
  for (const sensitive of [{ pan: "4111111111111111" }, { cvv: "123" }, { pin: "0000" }]) {
    assert.throws(() =>
      parseCardsRuntime({
        schemaVersion: 1,
        state: "READY",
        capability,
        issuerConnected: true,
        products: [],
        cards: [activeVirtualCard(sensitive)],
        message: "ready",
      }),
    );
  }
});

void test("cards client calls authenticated runtime endpoint", async () => {
  let url = "";
  let authorization = "";
  const fetcher: typeof fetch = (input, init) => {
    url = new Request(input).url;
    authorization = new Headers(init?.headers).get("authorization") ?? "";
    return Promise.resolve(
      new Response(
        JSON.stringify({
          schemaVersion: 1,
          state: "EMPTY",
          capability,
          issuerConnected: false,
          products: [],
          cards: [],
          message: "Aucun émetteur connecté.",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  };

  await getCardsRuntime(session, fetcher);
  assert.equal(url, "https://api.example.test/v1/cards/runtime");
  assert.equal(authorization, "Bearer token");
});
