/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  canonicalMansaClientVisualDirection,
  MANSA_CLIENT_SPACES,
} from "../src/theme/canonical-visual-direction";
import { clientSpaceThemes } from "../src/theme/tokens";
import { tabPositionDuringDrag } from "../src/utils/client-tab-scrub";

test("client shell keeps exactly five distinct accessible spaces", async () => {
  const [navigation, header, tabBar] = await Promise.all([
    readFile(new URL("../src/navigation/MainNavigation.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/ClientSpaceHeader.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/ClientSpaceTabBar.tsx", import.meta.url), "utf8"),
  ]);

  for (const label of ["Accueil", "Virements", "Finances", "Mansa+", "Services"])
    assert.match(navigation, new RegExp(`label: "${label.replace("+", "\\+")}"`));
  assert.doesNotMatch(navigation, /label: "Crédit"/);
  assert.match(navigation, /<ClientSpaceTabBar/);
  assert.match(tabBar, /accessibilityRole="tab"/);
  assert.match(tabBar, /accessibilityState=\{\{ selected: selectedTab \}\}/);
  assert.match(tabBar, /<MansaIcon/);
  assert.match(header, /<MansaIcon/);
  assert.doesNotMatch(navigation, /glyph: "/);
  assert.match(header, /accentColor=\{theme\.accent\}/);
  assert.match(header, /backgroundColor: colors\.background/);
  assert.match(navigation, /getClientProfileOverview\(runtime\.session\)/);
  assert.match(header, /<HomeProfileAvatar initials=\{profileInitials\} photo=\{profilePhoto\}/);
  assert.doesNotMatch(header, />\s*M\s*</);
  assert.deepEqual(Object.keys(clientSpaceThemes), MANSA_CLIENT_SPACES);
  for (const key of MANSA_CLIENT_SPACES) {
    const { accent, ambientGlow: glow } = canonicalMansaClientVisualDirection.spaces[key];
    assert.deepEqual(clientSpaceThemes[key], { accent, glow });
  }
});

test("the lens follows fractional motion and cannot leave the five slots", () => {
  assert.equal(tabPositionDuringDrag(1, 30, 60, 5), 1.5);
  assert.equal(tabPositionDuringDrag(1, -130, 60, 5), 0);
  assert.equal(tabPositionDuringDrag(2, 300, 60, 5), 4);
  assert.equal(tabPositionDuringDrag(2, 300, 0, 5), 2);
});
