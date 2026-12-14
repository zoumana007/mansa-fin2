import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const plusScreenUrl = new URL("../src/screens/MansaPlusScreen.tsx", import.meta.url);
const servicesScreenUrl = new URL("../src/screens/ServicesScreen.tsx", import.meta.url);
const myServicesScreenUrl = new URL("../src/screens/MyServicesScreen.tsx", import.meta.url);
const navigationUrl = new URL("../src/navigation/MainNavigation.tsx", import.meta.url);

void test("nested Mansa+ journeys return to their parent and Services links to real records", async () => {
  const [navigation, services] = await Promise.all([
    readFile(navigationUrl, "utf8"),
    readFile(servicesScreenUrl, "utf8"),
  ]);
  assert.match(navigation, /setMansaPlusPath\(\(path\) => path\.slice\(0, -1\)\)/);
  assert.match(navigation, /openFeature\("MesServices", "Services"\)/);
  assert.match(services, /accessibilityLabel="Rechercher un service"/);
  assert.match(services, /service\.organizationName/);
});

void test("Mansa+ keeps its data-driven glass shell without fabricated offers", async () => {
  const source = await readFile(plusScreenUrl, "utf8");
  assert.match(source, /clientSpaceThemes\.plus/);
  assert.match(source, /GlassPanel accentColor=\{plusTheme\.accent\}/);
  assert.match(source, /Aucun point, avantage, partenaire ou offre n’est simulé/);
  assert.match(source, /data\?\.snapshot\?\.sections/);
});

void test("Services keeps its Control-published catalogue and truthful unavailable states", async () => {
  const source = await readFile(servicesScreenUrl, "utf8");
  assert.match(source, /clientSpaceThemes\.services/);
  assert.match(source, /GlassPanel accentColor=\{servicesTheme\.accent\}/);
  assert.match(source, /publication et activation par Mansa Control/);
  assert.match(source, /data\?\.snapshot\?\.services/);
  assert.doesNotMatch(source, /service fictif|partenaire fictif/i);
});

void test("Mes services only renders authoritative published service context", async () => {
  const source = await readFile(myServicesScreenUrl, "utf8");
  assert.match(source, /getServicesRuntime\(session\)/);
  assert.match(source, /source autoritative/);
  assert.match(source, /Rien n’est créé localement/);
  assert.match(source, /Explorer les services/);
  assert.doesNotMatch(source, /échéance fictive|dossier fictif|référence fictive/i);
});
