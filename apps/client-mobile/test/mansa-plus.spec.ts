import assert from "node:assert/strict";
import test from "node:test";

import { getMansaPlusRuntime, parseMansaPlusRuntime } from "../src/api/mansa-plus";
import { isMansaPlusRuntimeSectionCollection } from "../../api-gateway/src/mansa-plus/mansa-plus-runtime";
import type { ClientSession } from "../src/api/client-session";

const session: ClientSession = {
  accessToken: "token",
  apiBaseUrl: "https://api.example.test/",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};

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

void test("published editorial media accepts a public HTTPS image, not a local or credentialed URL", () => {
  const runtime = (imageUrl: string) => ({
    schemaVersion: 1, state: "READY", capability, message: "ready",
    snapshot: { status: "PUBLISHED", appSurface: "CLIENT_MOBILE", version: 1,
      sections: [{
        sectionId: "partners", componentType: "PARTNER_GRID", placementKey: "partners", position: 0,
        contentVersion: 1, emptyBehavior: "COLLAPSE", trackingKey: "partners",
        items: [{ id: "lounge", title: "Lounge", destination: "LOUNGES", imageUrl }],
      }],
    },
  });
  const good = "https://images.example.test/lounge.webp";
  assert.equal(parseMansaPlusRuntime(runtime(good)).snapshot?.sections[0]?.items[0]?.imageUrl, good);
  assert.equal(isMansaPlusRuntimeSectionCollection(runtime(good).snapshot.sections), true);
  for (const url of ["file:///tmp/x.png", "http://images.example.test/x.png", "https://user@images.example.test/x.png", "https://127.0.0.1/x.png", "https://images.example.test/x.svg", "https://images.example.test/x.png?secret=test"]) {
    assert.throws(() => parseMansaPlusRuntime(runtime(url)));
    assert.equal(isMansaPlusRuntimeSectionCollection(runtime(url).snapshot.sections), false);
  }
});

void test("Mansa+ runtime uses the authenticated endpoint", async () => {
  let requestUrl = "";
  const fetcher: typeof fetch = (input) => {
    requestUrl = new Request(input).url;
    return Promise.resolve(
      new Response(
        JSON.stringify({
          schemaVersion: 1,
          state: "EMPTY",
          capability,
          snapshot: null,
          message: "Aucun contenu publié.",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  };

  const runtime = await getMansaPlusRuntime(session, fetcher);
  assert.equal(requestUrl, "https://api.example.test/v1/mansa-plus/runtime");
  assert.equal(runtime.state, "EMPTY");
});

void test("Mansa+ rejects unsupported component types in a published snapshot", () => {
  assert.throws(() =>
    parseMansaPlusRuntime({
      schemaVersion: 1,
      state: "READY",
      capability,
      message: "ready",
      snapshot: {
        id: "snap-1",
        version: 1,
        countryCode: "ML",
        appSurface: "CLIENT_MOBILE",
        locale: "fr-ML",
        validFrom: "2026-09-17T00:00:00.000Z",
        validUntil: null,
        publishedAt: "2026-09-17T00:00:00.000Z",
        schemaVersion: 1,
        contentHash: "hash",
        assetsManifestVersion: "1",
        eligibilityPolicyVersion: "1",
        status: "PUBLISHED",
        sections: [
          {
            sectionId: "bad",
            componentType: "ARBITRARY_SCRIPT",
            placementKey: "bad",
            position: 0,
            contentVersion: 1,
            emptyBehavior: "COLLAPSE",
            trackingKey: "bad",
            items: [],
          },
        ],
      },
    }),
  );
});

void test("Mansa+ rejects non-whitelisted destinations", () => {
  assert.throws(() =>
    parseMansaPlusRuntime({
      schemaVersion: 1,
      state: "READY",
      capability,
      message: "ready",
      snapshot: {
        id: "snap-1",
        version: 1,
        countryCode: "ML",
        appSurface: "CLIENT_MOBILE",
        locale: "fr-ML",
        validFrom: "2026-09-17T00:00:00.000Z",
        validUntil: null,
        publishedAt: "2026-09-17T00:00:00.000Z",
        schemaVersion: 1,
        contentHash: "hash",
        assetsManifestVersion: "1",
        eligibilityPolicyVersion: "1",
        status: "PUBLISHED",
        sections: [
          {
            sectionId: "hero",
            componentType: "LOYALTY_HERO",
            placementKey: "hero",
            position: 0,
            contentVersion: 1,
            emptyBehavior: "COLLAPSE",
            trackingKey: "hero",
            items: [{ id: "item", title: "Test", destination: "https://evil.example" }],
          },
        ],
      },
    }),
  );
});

void test("Mansa+ accepts a declared mini-product journey destination", () => {
  const runtime = parseMansaPlusRuntime({
    schemaVersion: 1,
    state: "READY",
    capability,
    message: "ready",
    snapshot: {
      id: "snap-1",
      version: 1,
      countryCode: "ML",
      appSurface: "CLIENT_MOBILE",
      locale: "fr-ML",
      validFrom: "2026-09-17T00:00:00.000Z",
      validUntil: null,
      publishedAt: "2026-09-17T00:00:00.000Z",
      schemaVersion: 1,
      contentHash: "hash",
      assetsManifestVersion: "1",
      eligibilityPolicyVersion: "1",
      status: "PUBLISHED",
      sections: [
        {
          sectionId: "travel",
          componentType: "MINI_PRODUCT_GRID",
          placementKey: "travel",
          position: 0,
          contentVersion: 1,
          emptyBehavior: "COLLAPSE",
          trackingKey: "travel",
          items: [{ id: "travel", title: "Voyages", destination: "TRAVEL" }],
        },
      ],
    },
  });
  assert.equal(runtime.snapshot?.sections[0]?.items[0]?.destination, "TRAVEL");
});
