import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const readScreen = (name: string) =>
  readFile(new URL(`../src/screens/${name}.tsx`, import.meta.url), "utf8");

void test("account surfaces use the shared glass and accessible motion primitives", async () => {
  const [cards, more, profile, notifications, support] = await Promise.all([
    readScreen("CardsScreen"),
    readScreen("MoreScreen"),
    readScreen("ProfileEditorScreen"),
    readScreen("NotificationsScreen"),
    readScreen("SupportScreen"),
  ]);

  for (const source of [cards, more, profile, notifications, support]) {
    assert.match(source, /GlassPanel/);
  }
  assert.match(cards, /MotionPressable/);
  assert.match(notifications, /MotionPressable/);
  assert.match(support, /MotionPressable/);
});

void test("cards and support keep truthful server-backed safety copy", async () => {
  const [cards, support] = await Promise.all([
    readScreen("CardsScreen"),
    readScreen("SupportScreen"),
  ]);
  assert.match(cards, /Aucune carte, aucun numéro et aucun avantage n’est simulé/);
  assert.match(cards, /getCardsRuntime/);
  assert.match(support, /listSupportTickets/);
  assert.match(support, /createSupportTicket/);
});
