/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("client shell keeps exactly five distinct accessible spaces", async () => {
  const [navigation, header, tokens] = await Promise.all([
    readFile(new URL("../src/navigation/MainNavigation.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/ClientSpaceHeader.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/theme/tokens.ts", import.meta.url), "utf8"),
  ]);

  for (const label of ["Accueil", "Virements", "Finances", "Mansa+", "Services"])
    assert.match(navigation, new RegExp(`label: "${label.replace("+", "\\+")}"`));
  assert.doesNotMatch(navigation, /label: "Crédit"/);
  assert.match(navigation, /accessibilityRole="tab"/);
  assert.match(navigation, /accessibilityState=\{\{ selected \}\}/);
  assert.match(navigation, /<MansaIcon/);
  assert.match(header, /<MansaIcon/);
  assert.doesNotMatch(navigation, /glyph: "/);
  assert.match(header, /accentColor=\{theme\.accent\}/);
  assert.match(header, /backgroundColor: colors\.background/);
  assert.match(navigation, /getClientProfileOverview\(runtime\.session\)/);
  assert.match(header, /profileInitials \?\? <MansaIcon color=\{theme\.accent\} name="profile"/);
  assert.doesNotMatch(header, />\s*M\s*</);
  for (const key of ["home", "transfers", "finance", "plus", "services"])
    assert.match(tokens, new RegExp(`${key}: \\{ accent:`));
});
