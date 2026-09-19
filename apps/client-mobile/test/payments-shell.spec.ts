/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("transfer space exposes connected accessible routes and Control unavailability copy", async () => {
  const source = await readFile(new URL("../src/screens/PaymentsScreen.tsx", import.meta.url), "utf8");

  for (const view of [
    "Payer",
    "Envoyer",
    "Demander",
    "Bénéficiaires",
    "Planifiés",
    "Dépenses",
    "Transferts",
  ])
    assert.match(source, new RegExp(`"${view}"`));
  assert.match(source, /accessibilityRole="tab"/);
  assert.match(source, /decision\.clientMessage/);
  assert.match(source, /<TransferQuickSheet/);
  assert.match(source, /clientSpaceThemes\.transfers/);
});
