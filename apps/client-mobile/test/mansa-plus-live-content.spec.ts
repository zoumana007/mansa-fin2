import assert from "node:assert/strict";
import test from "node:test";
import {
  activePlusSections,
  composePlusHome,
  filterPublicEvents,
  publicEventCatalogue,
} from "../src/utils/mansa-plus-live-content";
import { isPublicEventSummary, type PublicEventSummary } from "../src/api/public-event-summary";
import { isPublicEventSummary as serverValid } from "../../api-gateway/src/mansa-plus/public-event-summary";
import {
  parseMansaPlusRuntime,
  type MansaPlusRuntime,
  type MansaPlusSection,
  type MansaPlusItem,
} from "../src/api/mansa-plus";
import { isMansaPlusRuntimeSectionCollection } from "../../api-gateway/src/mansa-plus/mansa-plus-runtime";
import { mansaPlusPalette } from "../src/theme/mansa-plus-palette";
import { canonicalMansaClientVisualDirection } from "../src/theme/canonical-visual-direction";

const now = Date.parse("2027-01-01T00:00:00Z");
const publicEvent: PublicEventSummary = {
  visibility: "PUBLIC",
  category: "CHILL",
  city: "Bamako",
  venue: "Cinquantenaire",
  organizer: "Test uniquement",
  startsAt: "2027-06-19T17:00:00Z",
};
const item: MansaPlusItem = {
  id: "event",
  title: "Chill test",
  destination: "EVENTS",
  availability: "AVAILABLE",
  publicEvent,
};
function section(
  componentType: MansaPlusSection["componentType"],
  position: number,
  items: MansaPlusItem[],
): MansaPlusSection {
  return {
    sectionId: `${componentType}-${String(position)}`,
    componentType,
    placementKey: componentType,
    position,
    contentVersion: 1,
    emptyBehavior: "COLLAPSE",
    trackingKey: componentType,
    items,
  };
}
function runtime(sections: MansaPlusSection[]): MansaPlusRuntime {
  return {
    schemaVersion: 1,
    state: "READY",
    message: "Test",
    capability: {
      allowed: true,
      backendEnabled: true,
      configVersion: 1,
      visible: true,
      mode: "ENABLED",
      newOperationsEnabled: true,
      servicingEnabled: true,
      clientPresentation: "STANDARD",
      clientMessage: null,
      reasonCode: "ALLOWED",
    },
    snapshot: {
      id: "snap",
      status: "PUBLISHED",
      appSurface: "CLIENT_MOBILE",
      version: 1,
      countryCode: "ML",
      locale: "fr-ML",
      validFrom: "2026-01-01T00:00:00Z",
      validUntil: "2028-01-01T00:00:00Z",
      publishedAt: "2026-01-01T00:00:00Z",
      schemaVersion: 1,
      contentHash: "test",
      assetsManifestVersion: "1",
      eligibilityPolicyVersion: "1",
      sections,
    },
  };
}

void test("home uses real availability, merges published grids and keeps separately configured discovery/marketplace sections", () => {
  const unavailable: MansaPlusItem = {
    id: "disabled",
    title: "Hidden",
    destination: "ESIM",
    availability: "COMING_SOON",
  };
  const product = { ...item, id: "entry" };
  const catalogue = section("PARTNER_HORIZONTAL_RAIL", 1, [item, unavailable]);
  const data = runtime([
    section("CAMPAIGN_PROGRESS_CARD", 10, []),
    catalogue,
    section("DISCOVERY_CHIP_ROW", 3, []),
    section("MINI_PRODUCT_GRID", 0, [product, unavailable]),
    section("MINI_PRODUCT_GRID", 4, [{ ...product, id: "duplicate" }]),
    section("EDITORIAL_CARD_GRID", 2, []),
    section("SMART_BANNER_CAROUSEL", 5, [
      { id: "promotion", title: "Hidden", bannerKind: "PROMOTION" },
    ]),
    section("LEGAL_NOTICE", 7, [{ id: "legal", title: "Important" }]),
  ]);
  const model = composePlusHome(activePlusSections(data, now), true, now);
  assert.deepEqual(
    model.productSection?.items.map(({ id }) => id),
    ["entry"],
  );
  assert.deepEqual(
    model.marketplace.flatMap(({ items }) => items.map(({ id }) => id)),
    ["event"],
  );
  assert.equal(model.discovery.length, 1);
  assert.equal(model.editorial.length, 1);
  assert.equal(model.campaigns.length, 1);
  assert.equal(model.banners.length, 0);
  assert.equal(model.rest[0]?.items[0]?.id, "legal");
  assert.equal(composePlusHome([], false, now).productSection, undefined);
});

void test("unavailable, expired, future and missing snapshots cannot display a live catalogue", () => {
  const ready = runtime([section("PARTNER_GRID", 0, [item])]);
  assert.equal(activePlusSections(ready, now).length, 1);
  assert.deepEqual(activePlusSections(ready, Date.parse("2028-01-01T00:00:00Z")), []);
  assert.deepEqual(activePlusSections(ready, Date.parse("2025-01-01T00:00:00Z")), []);
  assert.deepEqual(
    activePlusSections({ ...ready, capability: { ...ready.capability, allowed: false } }, now),
    [],
  );
  assert.deepEqual(activePlusSections({ ...ready, state: "UNAVAILABLE", snapshot: null }, now), []);
  assert.deepEqual(activePlusSections(null, now), []);
});

void test("server and client agree on public-only event metadata, strict date and field validation", () => {
  const variants = [
    publicEvent,
    { ...publicEvent, visibility: "PRIVATE" },
    { ...publicEvent, category: "UNKNOWN" },
    { ...publicEvent, inviteCode: "secret" },
    { ...publicEvent, startsAt: "2027-02-31T17:00:00Z" },
    { ...publicEvent, endsAt: "2026-01-01T00:00:00Z" },
  ];
  variants.forEach((value, i) => {
    assert.equal(isPublicEventSummary(value), i === 0);
    assert.equal(serverValid(value), i === 0);
    const testSection = section("PARTNER_GRID", 0, [
      { ...item, publicEvent: value as PublicEventSummary },
    ]);
    assert.equal(isMansaPlusRuntimeSectionCollection([testSection]), i === 0);
    if (i === 0) assert.equal(parseMansaPlusRuntime(runtime([testSection])).state, "READY");
    else assert.throws(() => parseMansaPlusRuntime(runtime([testSection])));
  });
  for (const invalid of [
    { ...item, inviteCode: "secret" },
    { ...item, destination: "PARTNERS" as const },
  ]) {
    const testSection = section("PARTNER_GRID", 0, [invalid]);
    assert.equal(isMansaPlusRuntimeSectionCollection([testSection]), false);
    assert.throws(() => parseMansaPlusRuntime(runtime([testSection])));
  }
});

void test("event catalogue derives categories from public active metadata, excludes previews, private and expired data, and supports search", () => {
  const missing = {
    id: "fake",
    title: "Demo",
    destination: "EVENTS" as const,
    availability: "AVAILABLE" as const,
  };
  const expired: MansaPlusItem = {
    ...item,
    id: "old",
    publicEvent: { ...publicEvent, startsAt: "2026-01-01T00:00:00Z" },
  };
  const privateItem: MansaPlusItem = {
    ...item,
    id: "private",
    publicEvent: { ...publicEvent, visibility: "PRIVATE" as "PUBLIC" },
  };
  const events = publicEventCatalogue(
    [
      section("PARTNER_GRID", 0, [
        item,
        item,
        missing,
        expired,
        privateItem,
        { ...item, id: "disabled", availability: "WAITLIST" },
      ]),
    ],
    now,
  );
  assert.deepEqual(
    events.map(({ id }) => id),
    ["event"],
  );
  assert.equal(filterPublicEvents(events, "cinquantenaire", "CHILL").length, 1);
  assert.equal(filterPublicEvents(events, "BAMAKO", null).length, 1);
  assert.equal(filterPublicEvents(events, "", "CONCERT").length, 0);
});

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function contrast(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

void test("event surfaces stay neutral while the canonical Mansa+ accent remains accessible", () => {
  for (const palette of Object.values(mansaPlusPalette)) {
    const { accent, ...surfaces } = palette;
    for (const value of Object.values(surfaces)) assert.match(value, /^#([0-9A-F]{2})\1\1$/i);
    for (const surface of [palette.background, palette.surface, palette.selected]) {
      assert.ok(contrast(accent, surface) >= 4.5);
    }
    assert.notEqual(palette.text, palette.background);
  }
  assert.equal(
    mansaPlusPalette.dark.accent,
    canonicalMansaClientVisualDirection.spaces.plus.accent,
  );
  assert.notEqual(mansaPlusPalette.light.accent, mansaPlusPalette.dark.accent);
  assert.notEqual(mansaPlusPalette.dark.background, mansaPlusPalette.light.background);
});
