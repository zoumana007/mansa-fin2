import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  defaultHomeFraming,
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
