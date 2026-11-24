import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(
  fileURLToPath(new URL("../src/screens/CardsScreen.tsx", import.meta.url)),
  "utf8",
);

void test("cards screen never renders a full PAN or CVV placeholder", () => {
  assert.equal(source.includes("PAN complet"), false);
  assert.equal(source.includes("CVV"), false);
  assert.equal(source.includes("•••• {card.last4}"), true);
});

void test("cards empty state states that no card is simulated", () => {
  assert.equal(source.includes("Aucune carte, aucun numéro et aucun avantage n’est simulé"), true);
});

void test("the card wallet and issuer data fail independently, while details stay informational", () => {
  assert.doesNotMatch(source, /Promise\.all/);
  assert.match(source, /getWalletContext\(runtime\.session\)/);
  assert.match(source, /getCardsRuntime\(runtime\.session\)/);
  assert.match(source, /Détail et contrôles/);
  assert.match(source, /Aucune modification\s+n’est\s+disponible/);
  assert.doesNotMatch(source, /Portefeuille lié : \{card.fundingWalletId\}/);
});
