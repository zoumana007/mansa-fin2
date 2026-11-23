import assert from "node:assert/strict";
import test from "node:test";
import { bannerPage, selectMansaPlusBanners } from "../src/utils/mansa-plus-banners";
import type { MansaPlusSection } from "../src/api/mansa-plus";

const section: MansaPlusSection = {
  sectionId: "banner",
  componentType: "SMART_BANNER_CAROUSEL",
  placementKey: "DISCOVER",
  position: 0,
  contentVersion: 1,
  emptyBehavior: "SHOW_EMPTY_STATE",
  trackingKey: "banner",
  items: [
    { id: "promo", title: "Offre", bannerKind: "PROMOTION" },
    { id: "legacy", title: "Ancien contenu" },
    { id: "notice", title: "Information", bannerKind: "NOTICE" },
  ],
};

void test("hiding promotions leaves notices, unknown banners and non-promotion sections intact", () => {
  assert.deepEqual(
    selectMansaPlusBanners(section, true)?.items.map(({ id }) => id),
    ["notice", "legacy"],
  );
  assert.deepEqual(
    selectMansaPlusBanners(section, false)?.items.map(({ id }) => id),
    ["notice", "promo", "legacy"],
  );
  assert.equal(
    selectMansaPlusBanners({ ...section, items: section.items.slice(0, 1) }, true),
    null,
  );
  const legal: MansaPlusSection = { ...section, componentType: "LEGAL_NOTICE" };
  assert.equal(selectMansaPlusBanners(legal, true), legal);
});

void test("pagination follows the current measured card width and clamps to visible banners", () => {
  assert.equal(bannerPage(220, 220, 3), 1);
  assert.equal(bannerPage(418, 209, 3), 2);
  assert.equal(bannerPage(800, 230, 2), 1);
  assert.equal(bannerPage(-40, 230, 3), 0);
});
