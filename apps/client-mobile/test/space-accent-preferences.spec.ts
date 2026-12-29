import assert from "node:assert/strict";
import test from "node:test";
import {
  MANSA_CLIENT_SPACES,
  canonicalMansaClientVisualDirection,
} from "../src/theme/canonical-visual-direction";
import {
  defaultSpaceAccentIds,
  parseSpaceAccentPreferences,
  resolveSpaceAccent,
  standardSpaceAccents,
} from "../src/theme/space-accent-preferences";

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

void test("default accent preferences leave all five official space colors intact", () => {
  for (const space of MANSA_CLIENT_SPACES) {
    const resolved = resolveSpaceAccent(space, {}, "dark");
    assert.equal(resolved.id, defaultSpaceAccentIds[space]);
    assert.equal(resolved.accent, canonicalMansaClientVisualDirection.spaces[space].accent);
    assert.equal(resolved.glow, canonicalMansaClientVisualDirection.spaces[space].ambientGlow);
  }
});

void test("changing one space never changes another space and unknown or paid options are rejected", () => {
  const preferences = parseSpaceAccentPreferences({
    home: "mineral",
    plus: "rose",
    finance: "paid_theme",
    services: "constructor",
    transfers: "#FFFFFF",
    other: "olive",
  });
  assert.deepEqual(preferences, { home: "mineral", plus: "rose" });
  assert.equal(
    resolveSpaceAccent("home", preferences, "dark").accent,
    standardSpaceAccents.mineral.dark,
  );
  assert.equal(
    resolveSpaceAccent("plus", preferences, "dark").accent,
    standardSpaceAccents.rose.dark,
  );
  assert.equal(
    resolveSpaceAccent("finance", preferences, "dark").accent,
    canonicalMansaClientVisualDirection.spaces.finance.accent,
  );
  assert.deepEqual(parseSpaceAccentPreferences(null), {});
  assert.deepEqual(parseSpaceAccentPreferences(JSON.parse('{"__proto__":{"home":"rose"}}')), {});
});

void test("all Standard accents contrast against neutral surfaces in both modes", () => {
  assert.equal(Object.keys(standardSpaceAccents).length, 14);
  for (const { light, dark } of Object.values(standardSpaceAccents)) {
    assert.ok(contrast(light, "#FFFFFF") >= 4.5);
    assert.ok(contrast(light, "#F4F4F4") >= 4.5);
    assert.ok(contrast(dark, "#070809") >= 4.5);
    assert.ok(contrast(dark, "#171A1F") >= 4.5);
  }
  assert.deepEqual(Object.keys(resolveSpaceAccent("home", {}, "dark")), ["id", "accent", "glow"]);
});
