import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("home cards sit after Activity and use only masked summaries and the existing wallet", async () => {
  const [home, rail, navigation, wallet] = await Promise.all(
    [
      "screens/HomeScreen.tsx",
      "components/HomeCardsRail.tsx",
      "navigation/MainNavigation.tsx",
      "screens/CardsScreen.tsx",
    ].map((file) => readFile(new URL(`../src/${file}`, import.meta.url), "utf8")),
  );
  assert.ok(home);
  assert.ok(rail);
  assert.ok(navigation);
  assert.ok(wallet);
  assert.match(home, /Tout afficher[\s\S]*>Plus de liberté avec Mansa\+<[\s\S]*Widgets[\s\S]*<HomeCardsRail/u);
  assert.match(rail, /getCardsRuntime\(session\)/u);
  assert.match(rail, /cardId, displayName, last4/u);
  assert.doesNotMatch(rail, /expiryLabel|sensitiveDataAvailable|cardNumber|cvv/iu);
  assert.match(navigation, /initialCardId=\{initialCardId\}/u);
  assert.match(wallet, /cards\.find\(\(\{ cardId \}\) => cardId === detail\.id\)/u);
});
