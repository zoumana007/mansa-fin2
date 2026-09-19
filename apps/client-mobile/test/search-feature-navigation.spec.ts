import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const searchUrl = new URL("../src/screens/ClientGlobalSearchScreen.tsx", import.meta.url);
const statusUrl = new URL("../src/screens/ClientFeatureStatusScreen.tsx", import.meta.url);
const navigationUrl = new URL("../src/navigation/MainNavigation.tsx", import.meta.url);

void test("global search only exposes connected destinations and follows its source-space theme", async () => {
  const source = await readFile(searchUrl, "utf8");
  assert.match(source, /destinations/);
  assert.match(source, /destinations réellement raccordées/);
  assert.match(source, /clientSpaceThemes\[space\]/);
  assert.match(source, /MotionPressable/);
  assert.doesNotMatch(source, /marchand fictif|contact fictif/i);
});

void test("feature status surfaces inherit their owning space without simulating data", async () => {
  const source = await readFile(statusUrl, "utf8");
  assert.match(source, /ClientSpaceVisualKey/);
  assert.match(source, /GlassPanel accentColor=\{theme\.accent\}/);
});

void test("Cash Network returns to the actual source surface", async () => {
  const source = await readFile(navigationUrl, "utf8");
  assert.match(source, /cashReturnTo/);
  assert.match(source, /openCashNetwork\("Search"\)/);
  assert.match(source, /openCashNetwork\("Mansa\+"\)/);
  assert.match(source, /openCashNetwork\("Services"\)/);
  assert.match(source, /setActive\(cashReturnTo\)/);
});
