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

void test("the showcase separates published cards from non-actionable examples", async () => {
  const source = await readFile(screenUrl, "utf8");
  assert.match(source, /showcaseItems\.length/);
  assert.match(source, /REWARD_OFFER_CARD/);
  assert.match(source, /Ces exemples ne sont pas disponibles à l’achat/);
  const exampleRender = source.slice(
    source.indexOf("showcaseExamples.map"),
    source.indexOf('label="EXEMPLE FICTIF"') + 23,
  );
  assert.match(exampleRender, /EXEMPLE FICTIF/);
  assert.doesNotMatch(exampleRender, /onPress=/);
  assert.match(source, /stopColor=\{colors\.accent\}/);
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
