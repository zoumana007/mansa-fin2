import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

void test("Mansa Points is a connected loyalty subexperience, not a fake status page", async () => {
  const navigation = await readFile(
    new URL("../src/navigation/MainNavigation.tsx", import.meta.url),
    "utf8",
  );
  const screen = await readFile(
    new URL("../src/screens/LoyaltyScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(navigation, /<LoyaltyScreen/);
  assert.match(navigation, /<LoyaltyProgramsScreen/);
  assert.match(screen, /getClientLoyalty/);
  assert.match(screen, /distincts du wallet/);
});
