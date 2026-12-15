import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const plusScreenUrl = new URL("../src/screens/MansaPlusScreen.tsx", import.meta.url);
const servicesScreenUrl = new URL("../src/screens/ServicesScreen.tsx", import.meta.url);
const workspaceUrl = new URL("../src/screens/ServicesWorkspace.tsx", import.meta.url);
const navigationUrl = new URL("../src/navigation/MainNavigation.tsx", import.meta.url);

void test("nested Mansa+ journeys return to their parent and Services links to real records", async () => {
  const [navigation, services] = await Promise.all([
    readFile(navigationUrl, "utf8"),
    readFile(workspaceUrl, "utf8"),
  ]);
  assert.match(navigation, /setMansaPlusPath\(\(path\) => path\.slice\(0, -1\)\)/);
  assert.match(navigation, /setActive\("ServicesDocuments"\)/);
  assert.match(services, /accessibilityLabel="Explorer le catalogue Services"/);
  assert.match(services, /field\("Rechercher un service…"/);
  assert.match(services, /organizationName/);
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
  assert.match(source, /getServicesRuntime\(session\)/);
  assert.match(source, /publication et activation par Mansa Control/);
  assert.match(source, /data\?\.state === "READY"/);
  assert.match(source, /data\.snapshot\?\.services/);
});

void test("Services visually and operationally separates demonstration mode", async () => {
  const source = await readFile(workspaceUrl, "utf8");
  assert.match(source, /source autoritative/);
  assert.match(source, /MODE DÉMONSTRATION/);
  assert.match(source, /Aucun débit ni reçu officiel/);
  assert.match(source, /Le paiement et la démarche ont des statuts séparés/);
  assert.match(source, /if \(demo\)/);
  assert.doesNotMatch(source, /useCamera|requestCameraPermissions|postPayment|createPayment/);
});
