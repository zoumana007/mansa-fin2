import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

void test("Control exposes only governed loyalty lifecycle controls, never a manual points credit", async () => {
  const workspace = await readFile(
    new URL("../src/components/LoyaltyWorkspace.tsx", import.meta.url),
    "utf8",
  );
  const client = await readFile(
    new URL("../src/loyalty/loyalty-control-client.ts", import.meta.url),
    "utf8",
  );
  assert.match(workspace, /Créer le brouillon Points/);
  assert.match(workspace, /Soumettre/);
  assert.match(workspace, /Activer/);
  assert.doesNotMatch(workspace, /create.*point.*entry/i);
  assert.match(client, /loyalty\.program\.read/);
  assert.match(client, /"activate"/);
});
