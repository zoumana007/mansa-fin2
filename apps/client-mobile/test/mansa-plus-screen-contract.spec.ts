import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const screenUrl = new URL("../src/screens/MansaPlusScreen.tsx", import.meta.url);

void test("Mansa+ empty experience exposes product shells without fabricating commercial data", async () => {
  const source = await readFile(screenUrl, "utf8");
  assert.match(source, /productPreviewSections/);
  assert.match(source, /eSIM voyage/);
  assert.match(source, /prix, stocks, contrats, éligibilités et actions réelles ne s’affichent qu’après publication/);
  assert.match(source, /Mansa Control/);
});

void test("Mansa+ uses skeletons rather than a blocking spinner", async () => {
  const source = await readFile(screenUrl, "utf8");
  assert.match(source, /SkeletonBlock/);
  assert.doesNotMatch(source, /ActivityIndicator/);
});
