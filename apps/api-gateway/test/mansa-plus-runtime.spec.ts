import assert from "node:assert/strict";
import test from "node:test";

import { MansaPlusService } from "../src/mansa-plus/mansa-plus.service.js";
import { isMansaPlusRuntimeSectionCollection } from "../src/mansa-plus/mansa-plus-runtime.js";

void test("published banner classification is explicit, validated and backward compatible", () => {
  const section = {
    sectionId: "banner",
    componentType: "SMART_BANNER_CAROUSEL",
    placementKey: "DISCOVER",
    position: 0,
    contentVersion: 1,
    emptyBehavior: "COLLAPSE",
    trackingKey: "discover",
  };
  const items = [
    { id: "offer", title: "Offre publiée", bannerKind: "PROMOTION" },
    { id: "notice", title: "Information", bannerKind: "NOTICE" },
    { id: "legacy", title: "Contenu non classé" },
  ];
  assert.equal(isMansaPlusRuntimeSectionCollection([{ ...section, items }]), true);
  assert.equal(
    isMansaPlusRuntimeSectionCollection([
      { ...section, items: [{ ...items[0], bannerKind: "UNKNOWN" }] },
    ]),
    false,
  );
  assert.equal(
    isMansaPlusRuntimeSectionCollection([{ ...section, componentType: "LEGAL_NOTICE", items }]),
    false,
  );
});

const prisma = {
  user: { findUnique: () => Promise.resolve({ countryCode: "ML" }) },
  mansaPlusExperienceSnapshot: { findMany: () => Promise.resolve([]) },
};

void test("Control can publish display-only prices for the new catalogue destinations", () => {
  const section = {
    sectionId: "catalogue",
    componentType: "REWARD_OFFER_CARD",
    placementKey: "OFFERS",
    position: 0,
    contentVersion: 1,
    emptyBehavior: "COLLAPSE",
    trackingKey: "offers",
  };
  for (const destination of ["DONATIONS", "POINTS_POCKET"]) {
    const item = { id: destination, title: "Exemple", destination, priceLabel: "À partir de 9 €" };
    assert.equal(isMansaPlusRuntimeSectionCollection([{ ...section, items: [item] }]), true);
    for (const priceLabel of [9, "", "   ", "x".repeat(65)]) {
      assert.equal(
        isMansaPlusRuntimeSectionCollection([{ ...section, items: [{ ...item, priceLabel }] }]),
        false,
      );
    }
  }
});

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
  const service = new MansaPlusService(capabilities as never, prisma as never);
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
  const service = new MansaPlusService(capabilities as never, prisma as never);
  const runtime = await service.getRuntime("user-1");

  assert.equal(runtime.state, "UNAVAILABLE");
  assert.equal(runtime.snapshot, null);
  assert.equal(runtime.message, "Mansa+ est indisponible pour ce compte.");
});

void test("Mansa+ returns only a current validated published snapshot for the client country", async () => {
  const capabilities = {
    evaluateForClient: () =>
      Promise.resolve({
        allowed: true,
        backendEnabled: true,
        configVersion: 9,
        mode: "ENABLED",
        newOperationsEnabled: true,
        reasonCode: "ALLOWED",
        servicingEnabled: true,
        visible: true,
        clientPresentation: "STANDARD",
        clientMessage: null,
      }),
  };
  const current = new Date();
  const snapshotPrisma = {
    user: { findUnique: () => Promise.resolve({ countryCode: "ML" }) },
    mansaPlusExperienceSnapshot: {
      findMany: () =>
        Promise.resolve([
          {
            id: "snapshot-1",
            version: 3,
            countryCode: "ML",
            appSurface: "CLIENT_MOBILE",
            locale: "fr-ML",
            validFrom: current,
            validUntil: null,
            publishedAt: current,
            updatedAt: current,
            schemaVersion: 1,
            contentHash: "content-hash",
            assetsManifestVersion: "assets-1",
            eligibilityPolicyVersion: "rules-1",
            sections: [
              {
                sectionId: "hero",
                componentType: "LOYALTY_HERO",
                placementKey: "LOYALTY_HERO",
                position: 0,
                contentVersion: 1,
                emptyBehavior: "COLLAPSE",
                trackingKey: "hero",
                items: [{ id: "points", title: "Mansa Points" }],
              },
            ],
          },
        ]),
    },
  };

  const runtime = await new MansaPlusService(
    capabilities as never,
    snapshotPrisma as never,
  ).getRuntime("user-1");

  assert.equal(runtime.state, "READY");
  assert.ok(runtime.snapshot);
  assert.equal(runtime.snapshot.id, "snapshot-1");
  assert.equal(runtime.snapshot.sections[0]?.componentType, "LOYALTY_HERO");
});
