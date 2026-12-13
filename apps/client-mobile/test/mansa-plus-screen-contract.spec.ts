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

void test("Mansa+ keeps campaigns and genuine activity between products and the published catalogue", async () => {
  const source = await readFile(screenUrl, "utf8");
  const landing = source.slice(
    source.indexOf("function PlusLanding"),
    source.indexOf("function SkeletonBlock"),
  );
  const positions = [
    "{banners}",
    ">Produits<",
    "{campaigns}",
    ">Transactions<",
    "{afterProducts}",
  ].map((marker) => landing.replace(/\s+</g, "<").replace(/>\s+/g, ">").indexOf(marker));
  assert.ok(
    positions.every(
      (position, index) => position >= 0 && (index === 0 || position > positions[index - 1]!),
    ),
  );
  assert.match(landing, /membership\?\.history/);
  assert.match(landing, /membership\?\.points\.balance \?\? "—"/);
  assert.match(landing, /accessibilityState=\{\{ expanded \}\}/);
});
