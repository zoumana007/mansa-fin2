import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const screenUrl = new URL("../src/screens/MansaPlusScreen.tsx", import.meta.url);

void test("Mansa+ empty experience never fabricates loyalty data", async () => {
  const source = await readFile(screenUrl, "utf8");
  assert.match(source, /Aucun point, avantage, partenaire ou offre n’est simulé/);
  assert.match(source, /snapshot publié et éligible/);
});

void test("Mansa+ uses skeletons rather than a blocking spinner", async () => {
  const source = await readFile(screenUrl, "utf8");
  assert.match(source, /SkeletonBlock/);
  assert.doesNotMatch(source, /ActivityIndicator/);
});
