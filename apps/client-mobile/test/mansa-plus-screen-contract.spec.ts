import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const screenUrl = new URL("../src/screens/MansaPlusScreen.tsx", import.meta.url);
const journeyUrl = new URL("../src/screens/MansaPlusJourneyScreen.tsx", import.meta.url);

void test("product journeys keep the catalogue scoped and distinguish preparation from booking", async () => {
  const source = await readFile(journeyUrl, "utf8");
  assert.match(source, /destination === "PARTNERS" \|\| item\.destination === destination/);
  assert.match(source, /catalogueTitles\[destination\]/);
  assert.match(source, /Aucune réservation ni demande n’a été/);
  assert.match(source, /\["Pays", "Région", "International"\]/);
});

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

void test("the showcase renders only published marketplace sections, without synthetic examples", async () => {
  const source = await readFile(screenUrl, "utf8");
  assert.match(source, /marketplace\.length/);
  assert.doesNotMatch(source, /showcaseExamples|EXEMPLE FICTIF|spotlight\.map/);
  assert.match(source, /stopColor=\{colors\.accent\}/);
  const order = [
    "discovery.map(renderSection)",
    "editorial.map(renderSection)",
    "marketplace.length",
    "rest.map(renderSection)",
  ].map((marker) => source.indexOf(marker));
  assert.ok(
    order.every(
      (position, index) => position >= 0 && (index === 0 || position > (order[index - 1] ?? -1)),
    ),
  );
});

void test("Mansa+ keeps genuine activity after the published catalogue", async () => {
  const source = await readFile(screenUrl, "utf8");
  const landing = source.slice(
    source.indexOf("function PlusLanding"),
    source.indexOf("function SkeletonBlock"),
  );
  const positions = [
    "{banners}",
    ">Produits<",
    "{afterProducts}",
    "{campaigns}",
    ">Transactions<",
  ].map((marker) => landing.replace(/\s+</g, "<").replace(/>\s+/g, ">").indexOf(marker));
  assert.ok(
    positions.every(
      (position, index) =>
        position >= 0 && (index === 0 || position > (positions[index - 1] ?? -1)),
    ),
  );
  assert.match(landing, /membership\?\.history/);
  assert.match(landing, /membership\?\.points\.balance \?\? "—"/);
  assert.match(landing, /accessibilityState=\{\{ expanded \}\}/);
});
