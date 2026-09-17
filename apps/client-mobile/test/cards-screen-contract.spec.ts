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
