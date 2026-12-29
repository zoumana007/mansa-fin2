import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canonicalMansaClientVisualDirection } from "../src/theme/canonical-visual-direction";
import {
  defaultHomeFraming,
  homeAppearancePresets,
  homeAppearancePresetIds,
  homePhotoExtension,
  homePhotoFrame,
  parseHomeAppearance,
} from "../src/theme/home-appearance";

const valid = {
  version: 1,
  kind: "photo",
  file: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg",
  ...defaultHomeFraming,
};

void test("photo settings reject remote paths, stale records and out-of-range crop", () => {
  assert.deepEqual(parseHomeAppearance(null), { kind: "obsidian" });
  assert.deepEqual(parseHomeAppearance(JSON.stringify({ version: 1, kind: "sahel" })), {
    kind: "sahel",
  });
  assert.deepEqual(parseHomeAppearance(JSON.stringify(valid)), {
    kind: "photo",
    file: valid.file,
    ...defaultHomeFraming,
  });
  for (const wrong of [
    { file: "../private.jpg" },
    { file: "https://mansa.test/picture.png" },
    { zoom: 2.6 },
    { x: -2 },
    { version: 2 },
    { treatment: "other" },
  ]) {
    assert.deepEqual(parseHomeAppearance(JSON.stringify({ ...valid, ...wrong })), {
      kind: "obsidian",
    });
  }
});

void test("JPEG and PNG signatures and zoomed corner framing remain bounded", () => {
  assert.equal(homePhotoExtension(Uint8Array.of(255, 216, 255)), "jpg");
  assert.equal(homePhotoExtension(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)), "png");
  assert.throws(() => homePhotoExtension(Uint8Array.of(137, 80, 78)));
  for (const zoom of [1, 1.25, 2.5])
    for (const direction of [-1, 0, 1]) {
      const frame = homePhotoFrame({ ...defaultHomeFraming, zoom, x: direction, y: -direction });
      assert.ok(
        frame.x <= 0 && frame.y <= 0 && frame.x + frame.size >= 100 && frame.y + frame.size >= 100,
      );
    }
});

void test("the editor previews a hidden balance and persists only when Apply is selected", () => {
  const source = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  const editor = source("components/HomeAppearanceEditor.tsx");
  const home = source("screens/HomeScreen.tsx");
  assert.match(editor, /Aperçu du fond, solde masqué/);
  assert.doesNotMatch(editor, /availableBalance|accessToken/);
  assert.match(editor, /saveHomeAppearance\(session, draft\)/);
  assert.match(home, /<HomeAppearanceBackdrop appearance=\{appearance\} \/>/);
  assert.match(home, /const \[balanceVisible, setBalanceVisible\] = useState\(false\)/);
  assert.doesNotMatch(source("services/home-appearance-device.ts"), /fetch\(|upload|accessToken/);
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

void test("all built-in Standard presets persist compatibly without accepting arbitrary theme identifiers", () => {
  assert.equal(homeAppearancePresetIds.length, 9);
  for (const kind of homeAppearancePresetIds) {
    assert.deepEqual(parseHomeAppearance(JSON.stringify({ version: 1, kind })), { kind });
    const theme = homeAppearancePresets[kind];
    for (const value of [theme.backdrop, theme.financeBackdrop, theme.swatch]) {
      assert.match(value, /^#[0-9A-F]{6}$/i);
    }
    // Ambient surfaces must remain dark enough to preserve the established light content.
    for (const color of [theme.backdrop, theme.financeBackdrop]) {
      for (const text of [
        canonicalMansaClientVisualDirection.foundations.textPrimary,
        canonicalMansaClientVisualDirection.foundations.textSecondary,
      ]) {
        assert.ok(contrast(text, color) >= 4.5);
      }
    }
  }
  for (const kind of ["unknown", "__proto__", "constructor", "toString", "#FFFFFF", "premium"]) {
    assert.deepEqual(parseHomeAppearance(JSON.stringify({ version: 1, kind })), {
      kind: "obsidian",
    });
  }
});

void test("Accueil and Finances use the shared free catalog without modifying space accents or photo handling", () => {
  const source = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  assert.match(source("components/HomeAppearanceEditor.tsx"), /homeAppearancePresetIds\.map/);
  assert.match(
    source("components/HomeAppearanceBackdrop.tsx"),
    /homeAppearancePresets\[appearance\.kind\]\.backdrop/,
  );
  assert.match(source("screens/FinanceScreen.tsx"), /homeAppearancePresetIds\.map/);
  assert.match(
    source("screens/FinanceScreen.tsx"),
    /homeAppearancePresets\[appearance\.kind\]\.financeBackdrop/,
  );
  assert.match(
    source("screens/FinanceScreen.tsx"),
    /saveHomeAppearance\(appearanceScope, \{ kind: choice \}, "finance"\)/,
  );
});
